const express = require('express');
const router = express.Router();
const { fetch, ProxyAgent, Agent } = require('undici');

const $root = require('../proto/message.js');
const { v4: uuidv4, v5: uuidv5 } = require('uuid');
const { generateCursorBody, chunkToUtf8String, generateHashed64Hex, generateCursorChecksum } = require('../utils/utils.js');
const keyManager = require('../utils/keyManager.js');
const { generateRandomDevice, generateConsistentDevice } = require('../utils/deviceGenerator.js');
const { spawn } = require('child_process');
const path = require('path');
const admin = require('../models/admin');
const config = require('../config/config');

// 存储刷新状态的变量
let refreshStatus = {
  isRunning: false,
  status: 'idle', // idle, running, completed, failed
  message: '',
  startTime: null,
  endTime: null,
  error: null
};

// 检查是否已有管理员账号
router.get('/admin/check', (req, res) => {
  try {
    return res.json({
      success: true,
      exists: admin.hasAdmin()
    });
  } catch (error) {
    console.error('检查管理员账号失败:', error);
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 注册管理员
router.post('/admin/register', (req, res) => {
  try {
    const { username, password } = req.body;
    
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: '用户名和密码不能为空'
      });
    }
    
    const token = admin.register(username, password);
    
    return res.json({
      success: true,
      message: '注册成功',
      token
    });
  } catch (error) {
    console.error('注册管理员失败:', error);
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// 管理员登录
router.post('/admin/login', (req, res) => {
  try {
    const { username, password } = req.body;
    
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: '用户名和密码不能为空'
      });
    }
    
    const token = admin.login(username, password);
    
    return res.json({
      success: true,
      message: '登录成功',
      token
    });
  } catch (error) {
    console.error('登录失败:', error);
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// 验证token
router.get('/admin/verify', (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: '未提供认证token'
      });
    }
    
    const token = authHeader.split(' ')[1];
    const result = admin.verifyToken(token);
    
    return res.json(result);
  } catch (error) {
    console.error('验证token失败:', error);
    return res.status(401).json({
      success: false,
      message: error.message
    });
  }
});

// 添加API key管理路由
router.post("/api-keys", async (req, res) => {
  try {
    const { apiKey, cookieValues } = req.body;
    
    if (!apiKey || !cookieValues) {
      return res.status(400).json({
        error: 'API key and cookie values are required',
      });
    }
    
    keyManager.addOrUpdateApiKey(apiKey, cookieValues);
    
    return res.json({
      success: true,
      message: 'API key added or updated successfully',
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      error: 'Internal server error',
    });
  }
});

// 获取所有API Keys
router.get('/api-keys', (req, res) => {
  try {
    const apiKeys = keyManager.getAllApiKeys();
    const keysWithCookies = {};
    const apiKeysArray = [];
    
    for (const apiKey of apiKeys) {
      const cookies = keyManager.getAllCookiesForApiKey(apiKey);
      keysWithCookies[apiKey] = cookies;
      
      // 为前端准备数组格式的数据
      apiKeysArray.push({
        key: apiKey,
        cookieCount: cookies.length,
        cookies: cookies
      });
    }
    
    return res.json({
      success: true,
      data: keysWithCookies,  // 保持向后兼容
      apiKeys: apiKeysArray   // 新增数组格式供前端使用
    });
  } catch (error) {
    console.error('获取API Keys失败:', error);
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 重新加载API Keys（从文件重新读取）
router.post('/api-keys/reload', (req, res) => {
  try {
    console.log('正在重新加载API Keys...');
    
    // 重新从文件加载API Keys
    const loaded = keyManager.loadApiKeysFromFile();
    
    // 重新加载无效cookies
    keyManager.loadInvalidCookiesFromFile();
    
    // 获取加载后的统计信息
    const apiKeys = keyManager.getAllApiKeys();
    let totalCookies = 0;
    for (const apiKey of apiKeys) {
      totalCookies += keyManager.getAllCookiesForApiKey(apiKey).length;
    }
    
    console.log(`重新加载完成: ${apiKeys.length} 个API Key，${totalCookies} 个Cookie`);
    
    return res.json({
      success: true,
      message: `成功重新加载 ${apiKeys.length} 个API Key，共 ${totalCookies} 个Cookie`,
      data: {
        apiKeyCount: apiKeys.length,
        totalCookies: totalCookies
      }
    });
  } catch (error) {
    console.error('重新加载API Keys失败:', error);
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// 删除API key
router.delete("/api-keys/:apiKey", async (req, res) => {
  try {
    const { apiKey } = req.params;
    
    keyManager.removeApiKey(apiKey);
    
    return res.json({
      success: true,
      message: 'API key removed successfully',
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      error: 'Internal server error',
    });
  }
});

// 获取特定API Key的Cookie值
router.get("/api-keys/:apiKey/cookies", async (req, res) => {
  try {
    const { apiKey } = req.params;
    console.log(`收到获取API Key ${apiKey}的Cookie值请求`);
    
    const cookies = keyManager.getAllCookiesForApiKey(apiKey);
    console.log(`API Key ${apiKey}的Cookie值:`, cookies);
    
    return res.json({
      success: true,
      cookies: cookies
    });
  } catch (error) {
    console.error(`获取API Key ${req.params.apiKey}的Cookie值失败:`, error);
    return res.status(500).json({
      error: 'Internal server error',
      message: error.message
    });
  }
});

// 获取所有无效的cookie
router.get("/invalid-cookies", async (req, res) => {
  try {
    const invalidCookies = keyManager.getInvalidCookies();
    
    return res.json({
      success: true,
      invalidCookies: Array.from(invalidCookies)
    });
  } catch (error) {
    console.error('获取无效cookie失败:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: error.message
    });
  }
});

// 清除特定的无效cookie
router.delete("/invalid-cookies/:cookie", async (req, res) => {
  try {
    const { cookie } = req.params;
    const success = keyManager.clearInvalidCookie(cookie);
    
    return res.json({
      success: success,
      message: success ? '无效cookie已清除' : '未找到指定的无效cookie'
    });
  } catch (error) {
    console.error('清除无效cookie失败:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: error.message
    });
  }
});

// 清除所有无效cookie
router.delete("/invalid-cookies", async (req, res) => {
  try {
    keyManager.clearAllInvalidCookies();
    
    return res.json({
      success: true,
      message: '所有无效cookie已清除'
    });
  } catch (error) {
    console.error('清除所有无效cookie失败:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: error.message
    });
  }
});

router.get("/models", async (req, res) => {
  try{
    let bearerToken = req.headers.authorization?.replace('Bearer ', '');
    
    // 使用keyManager获取实际的cookie
    let authToken = keyManager.getCookieForApiKey(bearerToken);
    
    if (authToken && authToken.includes('%3A%3A')) {
      authToken = authToken.split('%3A%3A')[1];
    }
    else if (authToken && authToken.includes('::')) {
      authToken = authToken.split('::')[1];
    }

    const checksum = req.headers['x-cursor-checksum'] 
      ?? process.env['x-cursor-checksum'] 
      ?? generateCursorChecksum(authToken.trim());
    
    // 生成随机设备信息
    const deviceInfo = generateRandomDevice();

    const availableModelsResponse = await fetch("https://api2.cursor.sh/aiserver.v1.AiService/AvailableModels", {
      method: 'POST',
      headers: {
        'accept-encoding': 'gzip',
        'authorization': `Bearer ${authToken}`,
        'connect-protocol-version': '1',
        'content-type': 'application/proto',
        'user-agent': deviceInfo.userAgent,
        'x-cursor-checksum': checksum,
        'x-cursor-client-version': deviceInfo.cursorVersion,
        'x-cursor-config-version': uuidv4(),
        'x-cursor-timezone': deviceInfo.timezone,
        'x-ghost-mode': 'true',
        'x-cursor-usage-pricing': 'true', // 尝试添加Usage-based pricing请求头
        'Host': 'api2.cursor.sh',
      },
    })
    const data = await availableModelsResponse.arrayBuffer();
    const buffer = Buffer.from(data);
    try{
      const models = $root.AvailableModelsResponse.decode(buffer).models;

      return res.json({
        object: "list",
        data: models.map(model => ({
          id: model.name,
          created: Date.now(),
          object: 'model',
          owned_by: 'cursor'
        }))
      })
    } catch (error) {
      const text = buffer.toString('utf-8');
      throw new Error(text);      
    }
  }
  catch (error) {
    console.error(error);
    return res.status(500).json({
      error: 'Internal server error',
    });
  }
})

router.post('/chat/completions', async (req, res) => {
  // o1开头的模型，不支持流式输出
  if (req.body.model.startsWith('o1-') && req.body.stream) {
    return res.status(400).json({
      error: 'Model not supported stream',
    });
  }

  try {
    // 确保正确获取multi_cookie参数，可以从请求体、查询参数或环境变量获取
    const { model, messages, stream = false } = req.body;
    
    let bearerToken = req.headers.authorization?.replace('Bearer ', '');
    
    // 打印正在调用的模型
    console.log(`\n===== 开始调用模型: ${model}, 流式模式: ${stream} =====`);
    
    // 打印收到的完整提问文本
    console.log('\n===== 收到的提问内容 =====');
    messages.forEach((msg, index) => {
      console.log(`\n[消息 ${index + 1}] 角色: ${msg.role}`);
      if (Array.isArray(msg.content)) {
        msg.content.forEach((item, itemIndex) => {
          if (item.type === 'text') {
            console.log(`  [文本 ${itemIndex + 1}]: ${item.text}`);
          } else if (item.type === 'image_url') {
            const imageInfo = item.image_url?.url?.substring(0, 100) || 'N/A';
            console.log(`  [图片 ${itemIndex + 1}]: ${imageInfo}...`);
          } else {
            console.log(`  [其他类型 ${itemIndex + 1}]: ${JSON.stringify(item).substring(0, 100)}...`);
          }
        });
      } else {
        console.log(`  内容: ${msg.content}`);
      }
    });
    console.log('\n===== 提问内容结束 =====\n');
    
    // 添加自动重试逻辑的变量
    let allCookiesForKey = keyManager.getAllCookiesForApiKey(bearerToken);
    let triedCookies = new Set(); // 用于跟踪已尝试过的Cookie
    let retryCount = 0; // 尝试次数
    let lastError = null; // 最后一次错误
    let responseCompleted = false; // 标记响应是否完成
    
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: 'Invalid request. Messages should be a non-empty array.',
      });
    }
    
    // 为整个请求生成一次设备信息（在重试循环外部）
    const mainDeviceInfo = generateRandomDevice();
    
    // 准备请求体（只需要执行一次）
    // 传递设备信息给 generateCursorBody
    const cursorBody = await generateCursorBody(messages, model, mainDeviceInfo);
    
    // 添加代理支持
    const dispatcher = config.proxy && config.proxy.enabled
      ? new ProxyAgent(config.proxy.url, { allowH2: true })
      : new Agent({ allowH2: true });
    
    // 开始重试循环
    while (!responseCompleted && allCookiesForKey.length > triedCookies.size) {
      // 获取下一个未尝试过的Cookie
      let authToken = null;
      for (const cookie of allCookiesForKey) {
        if (!triedCookies.has(cookie)) {
          authToken = cookie;
          triedCookies.add(cookie);
          break;
        }
      }
      
      // 如果没有可用的Cookie，跳出循环
      if (!authToken) {
        break;
      }
      
      retryCount++;
      console.log(`[${model}] 尝试使用第 ${retryCount} 个Cookie: ${authToken.substring(0, 10)}...`);
      
      // 保存原始cookie，用于后续可能的错误处理
      const originalAuthToken = authToken;
      
      if (authToken && authToken.includes('%3A%3A')) {
        authToken = authToken.split('%3A%3A')[1];
      }
      else if (authToken && authToken.includes('::')) {
        authToken = authToken.split('::')[1];
      }
      
      try {
        const checksum = req.headers['x-cursor-checksum'] 
          ?? process.env['x-cursor-checksum'] 
          ?? generateCursorChecksum(authToken.trim());

        const sessionid = uuidv5(authToken, uuidv5.DNS);
        const clientKey = generateHashed64Hex(authToken)
        
        // 为每个请求生成随机设备信息（或使用一致性设备信息）
        // 使用 generateConsistentDevice 可以让同一个 token 使用相同的设备信息
        // 使用 generateRandomDevice 则每次都完全随机
        const deviceInfo = generateRandomDevice();  // 或者使用 generateConsistentDevice(authToken)
        
        // Request the AvailableModels before StreamChat.
        const availableModelsResponse = await fetch("https://api2.cursor.sh/aiserver.v1.AiService/AvailableModels", {
          method: 'POST',
          headers: {
            'accept-encoding': 'gzip',
            'authorization': `Bearer ${authToken}`,
            'connect-protocol-version': '1',
            'content-type': 'application/proto',
            'user-agent': deviceInfo.userAgent,
            'x-amzn-trace-id': `Root=${uuidv4()}`,
            'x-client-key': clientKey,
            'x-cursor-checksum': checksum,
            'x-cursor-client-version': deviceInfo.cursorVersion,
            'x-cursor-timezone': deviceInfo.timezone,
            'x-ghost-mode': 'true',
            "x-request-id": uuidv4(),
            "x-session-id": sessionid,
            'x-cursor-usage-pricing': 'true', // 尝试添加Usage-based pricing请求头
            'Host': 'api2.cursor.sh',
          },
        });
        
        // 更新接口地址为 StreamUnifiedChatWithTools
        const response = await fetch('https://api2.cursor.sh/aiserver.v1.ChatService/StreamUnifiedChatWithTools', {
          method: 'POST',
          headers: {
            'authorization': `Bearer ${authToken}`,
            'connect-accept-encoding': 'gzip',
            'connect-content-encoding': 'gzip',
            'connect-protocol-version': '1',
            'content-type': 'application/connect+proto',
            'user-agent': deviceInfo.userAgent,
            'x-amzn-trace-id': `Root=${uuidv4()}`,
            'x-client-key': clientKey,
            'x-cursor-checksum': checksum,
            'x-cursor-client-version': deviceInfo.cursorVersion,
            'x-cursor-config-version': uuidv4(),
            'x-cursor-timezone': deviceInfo.timezone,
            'x-ghost-mode': 'true',
            'x-request-id': uuidv4(),
            'x-session-id': sessionid,
            'x-cursor-usage-pricing': 'true', // 尝试添加Usage-based pricing请求头
            'Host': 'api2.cursor.sh',
          },
          body: cursorBody,
          dispatcher: dispatcher,
          timeout: {
            connect: 5000,
            read: 30000
          }
        });

        // 处理响应
        if (stream) {
          // 只在第一次尝试或请求成功时设置头部
          if (!res.headersSent) {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
          }

          const responseId = `chatcmpl-${uuidv4()}`;

          try {
            let responseEnded = false; // 标记响应是否已结束
            let buffer = Buffer.alloc(0); // 初始化缓冲区
            let streamHasStarted = false; // 标记是否已经开始向客户端发送数据
            let dataChunksSent = 0; // 计数已发送的数据块数

            for await (const chunk of response.body) {
              if (responseEnded) continue; // 如果已结束，忽略后续块

              buffer = Buffer.concat([buffer, chunk]); // 追加到缓冲区

              while (buffer.length >= 5) { // 至少需要5字节来解析消息头
                const magicNumber = buffer.readUInt8(0);
                const dataLength = buffer.readUInt32BE(1); // 读取大端序的4字节长度

                if (buffer.length >= 5 + dataLength) {
                  // 缓冲区包含至少一个完整的消息
                  const messageData = buffer.subarray(5, 5 + dataLength);
                  buffer = buffer.subarray(5 + dataLength); // 从缓冲区移除已处理的消息

                  try {
                    let processedContent = '';
                    let isError = false;
                    let errorObject = null;

                    if (magicNumber === 0 || magicNumber === 1) { // Protobuf message
                      const gunzipData = magicNumber === 0 ? messageData : require('zlib').gunzipSync(messageData);
                      const responseMessage = $root.StreamUnifiedChatWithToolsResponse.decode(gunzipData);
                      
                      const thinking = responseMessage?.message?.thinking?.content;
                      const content = responseMessage?.message?.content;
                      
                      if (thinking !== undefined) processedContent += thinking;
                      if (content !== undefined) processedContent += content;
                      
                    } else if (magicNumber === 2 || magicNumber === 3) { // JSON error message
                      const gunzipData = magicNumber === 2 ? messageData : require('zlib').gunzipSync(messageData);
                      const utf8 = gunzipData.toString('utf-8');
                      try {
                          const message = JSON.parse(utf8);
                          // 检查是否是空对象 {}
                          if (typeof message === 'object' && message !== null && Object.keys(message).length === 0 && message.constructor === Object) {
                              continue; // 如果是空对象，直接处理缓冲区下一个消息
                          }
                          
                          if (message && message.error) {
                              isError = true;
                              errorObject = message; // 保存错误对象
                              console.error("[Stream] Received JSON error from Cursor:", JSON.stringify(message.error));
                          } else {
                              // 收到非错误、非空的JSON？记录一下
                              console.warn("[Stream] Received unexpected non-error JSON message:", utf8);
                              processedContent = `[Unexpected JSON: ${utf8.substring(0,100)}...]`;
                          }
                      } catch (jsonParseError) {
                          console.error("[Stream] Error parsing JSON message:", jsonParseError, "Original data:", utf8);
                          processedContent = `[Error parsing JSON response]`;
                      }
                    } else {
                      console.warn(`[Stream] Unknown magic number: ${magicNumber}`);
                      // 可以选择忽略或记录
                    }

                    // 处理错误或发送内容
                    if (isError && errorObject) {
                      const errorStr = typeof errorObject.error === 'string' ? errorObject.error : JSON.stringify(errorObject.error);
                      const errorResult = handleCursorError(errorStr, bearerToken, originalAuthToken);

                      if (errorResult.shouldRemoveCookie) {
                        const removed = keyManager.removeCookieFromApiKey(bearerToken, originalAuthToken);
                        console.log(`[Stream] Cookie移除${removed ? '成功' : '失败'}`);
                        
                        // 如果还没有向客户端发送任何数据，我们可以尝试下一个Cookie
                        if (!streamHasStarted && dataChunksSent === 0) {
                          console.log(`[Stream] 尚未开始流式传输，尝试下一个Cookie`);
                          responseEnded = true;
                          break; // 跳出解析循环，尝试下一个Cookie
                        } else {
                          // 已经向客户端发送了数据，无法切换至另一个Cookie，必须将错误报告给客户端
                          if (removed) {
                            errorResult.message = `⚠️ 目前Cookie已从API Key中移除 ⚠️\n\n${errorResult.message}`;
                          }
                          
                          // 发送错误信息块
                          res.write(
                            `data: ${JSON.stringify({
                              id: responseId, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: req.body.model,
                              choices: [{ index: 0, delta: { content: errorResult.message } }]
                            })}\n\n`
                          );
                          res.write('data: [DONE]\n\n');
                          responseEnded = true;
                          responseCompleted = true; // 标记整个请求响应已完成
                          res.end(); // 遇到错误直接结束响应
                        }
                        break; // 跳出 while 循环
                      } else {
                        // 如果是非需要移除Cookie的错误，直接向客户端报告
                        // 发送错误信息块
                        res.write(
                          `data: ${JSON.stringify({
                            id: responseId, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: req.body.model,
                            choices: [{ index: 0, delta: { content: errorResult.message } }]
                          })}\n\n`
                        );
                        res.write('data: [DONE]\n\n');
                        responseEnded = true;
                        responseCompleted = true; // 标记整个请求响应已完成
                        res.end(); // 遇到错误直接结束响应
                        break; // 跳出 while 循环
                      }
                    } else if (processedContent && processedContent.length > 0) {
                      // 发送正常内容块
                      streamHasStarted = true; // 标记流已开始
                      dataChunksSent++; // 增加已发送数据块计数
                      
                      res.write(
                        `data: ${JSON.stringify({
                          id: responseId, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: req.body.model,
                          choices: [{ index: 0, delta: { content: processedContent } }]
                        })}\n\n`
                      );
                    }

                  } catch (processingError) {
                    console.error('[Stream] Error processing message data:', processingError);
                    // 如果尚未向客户端发送任何数据，我们可以尝试下一个Cookie
                    if (!streamHasStarted && dataChunksSent === 0) {
                      console.log(`[Stream] 处理消息时出错，但尚未开始流式传输，尝试下一个Cookie`);
                      responseEnded = true;
                      break; // 跳出解析循环，尝试下一个Cookie
                    }
                    
                    // 已经发送了数据，必须向客户端报告错误
                    const errorMessage = `处理响应块时出错: ${processingError.message || ''}`;
                    res.write(
                      `data: ${JSON.stringify({
                        id: responseId, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: req.body.model,
                        choices: [{ index: 0, delta: { content: errorMessage } }]
                      })}\n\n`
                    );
                  }

                } else {
                  // 缓冲区数据不足以构成一个完整消息，跳出 while 循环等待更多数据
                  break;
                }
              } // end while
              
              // 如果结束了响应，退出循环
              if (responseEnded) {
                break;
              }
            } // end for await

            // 如果流式传输成功完成
            if (!responseEnded) {
              res.write('data: [DONE]\n\n');
              res.end();
              responseCompleted = true; // 标记整个请求响应已完成
              console.log(`[${model}] 流式响应成功完成`);
            } else if (!streamHasStarted && dataChunksSent === 0) {
              // 如果响应结束但没有发送任何数据，继续尝试下一个Cookie
              console.log(`[${model}] 响应已结束但未发送数据，继续尝试下一个Cookie`);
              // 不设置responseCompleted，允许重试循环继续
            }

          } catch (streamError) {
            console.error('Stream error:', streamError);
            lastError = streamError;
            
            // 如果尚未向客户端发送任何响应，我们可以尝试下一个Cookie
            if (!res.headersSent) {
              console.log(`尝试使用下一个Cookie...`);
              // 继续下一次循环尝试
              continue;
            }
            
            // 已经向客户端发送了头部，必须完成响应
            if (!res.writableEnded) {
              if (streamError.name === 'TimeoutError') {
                // 将超时错误作为assistant消息发送
                const errorMessage = `⚠️ 请求超时 ⚠️\n\n错误：服务器响应超时，请稍后重试。`;
                res.write(
                  `data: ${JSON.stringify({
                    id: responseId,
                    object: 'chat.completion.chunk',
                    created: Math.floor(Date.now() / 1000),
                    model: req.body.model,
                    choices: [{ index: 0, delta: { content: errorMessage } }]
                  })}\n\n`
                );
              } else {
                // 将处理错误作为assistant消息发送
                const errorMessage = `⚠️ 处理错误 ⚠️\n\n错误：流处理出错，请稍后重试。\n\n${streamError.message || ''}`;
                res.write(
                  `data: ${JSON.stringify({
                    id: responseId,
                    object: 'chat.completion.chunk',
                    created: Math.floor(Date.now() / 1000),
                    model: req.body.model,
                    choices: [{ index: 0, delta: { content: errorMessage } }]
                  })}\n\n`
                );
              }
              res.write('data: [DONE]\n\n');
              res.end();
              responseCompleted = true; // 标记整个请求响应已完成
            }
          }
        } else {
          // 非流式响应处理
          try {
            let text = '';
            let responseSuccess = true; // 标记响应是否成功
            
            for await (const chunk of response.body) {
              const chunkText = chunkToUtf8String(chunk);
              
              // 检查是否返回了错误对象
              if (chunkText && typeof chunkText === 'object' && chunkText.error) {
                const errorStr = typeof chunkText.error === 'string' ? chunkText.error : JSON.stringify(chunkText.error);
                const errorResult = handleCursorError(errorStr, bearerToken, originalAuthToken);
                
                // 如果是需要移除的cookie，从API Key中移除并尝试下一个Cookie
                if (errorResult.shouldRemoveCookie) {
                  const removed = keyManager.removeCookieFromApiKey(bearerToken, originalAuthToken);
                  console.log(`Cookie移除${removed ? '成功' : '失败'}`);
                  responseSuccess = false; // 标记响应失败，后续会尝试下一个Cookie
                  break; // 退出响应处理循环
                } else {
                  // 如果是非需要移除Cookie的错误，直接向客户端报告
                  if (!res.headersSent) {
                    res.json({
                      id: `chatcmpl-${uuidv4()}`,
                      object: 'chat.completion',
                      created: Math.floor(Date.now() / 1000),
                      model,
                      choices: [
                        {
                          index: 0,
                          message: {
                            role: 'assistant',
                            content: errorResult.message,
                          },
                          finish_reason: 'stop',
                        },
                      ],
                      usage: {
                        prompt_tokens: 0,
                        completion_tokens: 0,
                        total_tokens: 0,
                      },
                    });
                    responseCompleted = true; // 标记整个请求响应已完成
                  }
                  return; // 直接返回，不再尝试其他Cookie
                }
              }
              
              // 正常文本，添加到结果中
              if (chunkText && typeof chunkText === 'string') {
                text += chunkText;
              }
            }
            
            // 如果响应处理成功完成
            if (responseSuccess && !res.headersSent) {
              // 对解析后的字符串进行进一步处理
              text = text.replace(/^.*<\|END_USER\|>/s, '');
              text = text.replace(/^\n[a-zA-Z]?/, '').trim();

              res.json({
                id: `chatcmpl-${uuidv4()}`,
                object: 'chat.completion',
                created: Math.floor(Date.now() / 1000),
                model,
                choices: [
                  {
                    index: 0,
                    message: {
                      role: 'assistant',
                      content: text,
                    },
                    finish_reason: 'stop',
                  },
                ],
                usage: {
                  prompt_tokens: 0,
                  completion_tokens: 0,
                  total_tokens: 0,
                },
              });
              responseCompleted = true; // 标记整个请求响应已完成
              console.log(`[${model}] 非流式响应成功完成`);
            } else if (!responseSuccess) {
              // 响应处理失败但可能是Cookie问题，继续尝试下一个Cookie
              console.log(`非流式响应失败，尝试下一个Cookie...`);
              // 不设置responseCompleted，允许重试循环继续
            }
          } catch (error) {
            console.error('Non-stream error:', error);
            lastError = error;
            
            // A. 如果尚未向客户端发送任何响应，我们可以尝试下一个Cookie
            if (!res.headersSent) {
              if (error.name === 'TimeoutError' || error.name === 'AbortError') {
                console.log(`请求超时或中止，尝试使用下一个Cookie...`);
                // 继续下一次循环尝试
                continue;
              }
              
              // 对于其他错误，如果已经尝试了所有Cookie，则返回错误
              if (triedCookies.size >= allCookiesForKey.length) {
                // 使用统一的错误格式
                const errorMessage = `⚠️ 请求超时 ⚠️\n\n错误：服务器响应超时，请稍后重试。`;
                res.json({
                  id: `chatcmpl-${uuidv4()}`,
                  object: 'chat.completion',
                  created: Math.floor(Date.now() / 1000),
                  model: req.body.model || 'unknown',
                  choices: [
                    {
                      index: 0,
                      message: {
                        role: 'assistant',
                        content: errorMessage,
                      },
                      finish_reason: 'stop',
                    },
                  ],
                  usage: {
                    prompt_tokens: 0,
                    completion_tokens: 0,
                    total_tokens: 0,
                  },
                });
                responseCompleted = true; // 标记整个请求响应已完成
                return;
              }
              
              // 继续尝试下一个Cookie
              continue;
            } else {
              // B. 已经向客户端发送了响应，无法继续尝试，必须抛出错误
              throw error;
            }
          }
        }
      } catch (requestError) {
        // 请求层面的错误处理
        console.error(`尝试使用Cookie ${originalAuthToken.substring(0, 10)}... 时发生错误:`, requestError);
        lastError = requestError;
        
        // 如果是连接错误或超时，尝试下一个Cookie
        if (requestError.name === 'AbortError' || requestError.name === 'TimeoutError' || requestError.code === 'ECONNREFUSED' || requestError.code === 'ECONNRESET') {
          console.log(`连接错误或超时，尝试下一个Cookie...`);
          continue;
        }
        
        // 其他错误，如果已经向客户端发送了响应，必须完成响应
        if (res.headersSent) {
          throw requestError;
        }
      }
    } // 结束重试循环
    
    // 如果尝试了所有Cookie但仍未完成响应
    if (!responseCompleted && !res.headersSent) {
      console.error(`[${model}] 所有Cookie (${triedCookies.size}/${allCookiesForKey.length}) 都已尝试，均失败`);
      
      // 创建一个友好的错误信息
      const errorMessage = lastError 
        ? `所有可用的Cookie都已尝试但均失败。最后一个错误: ${lastError.message || '未知错误'}`
        : `所有可用的Cookie都已尝试但均失败。请添加新的有效Cookie或刷新现有Cookie。`;
      
      if (stream) {
        // 流式响应格式
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        
        const responseId = `chatcmpl-${uuidv4()}`;
        res.write(
          `data: ${JSON.stringify({
            id: responseId,
            object: 'chat.completion.chunk',
            created: Math.floor(Date.now() / 1000),
            model: req.body.model || 'unknown',
            choices: [
              {
                index: 0,
                delta: {
                  content: errorMessage,
                },
              },
            ],
          })}\n\n`
        );
        res.write('data: [DONE]\n\n');
        res.end();
      } else {
        // 非流式响应格式
        res.json({
          id: `chatcmpl-${uuidv4()}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: req.body.model || 'unknown',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: errorMessage,
              },
              finish_reason: 'stop',
            },
          ],
          usage: {
            prompt_tokens: 0,
            completion_tokens: 0,
            total_tokens: 0,
          },
        });
      }
    }
  } catch (error) {
    console.error(`[${req.body.model || 'unknown'}] 全局错误:`, error);
    if (!res.headersSent) {
      const errorText = error.name === 'TimeoutError' ? '请求超时' : '服务器内部错误';
      
      if (req.body.stream) {
        // 流式响应格式的错误
        const responseId = `chatcmpl-${uuidv4()}`;
        // 添加清晰的错误提示
        const errorMessage = `⚠️ 请求失败 ⚠️\n\n错误：${errorText}，请稍后重试。\n\n${error.message || ''}`;
        res.write(
          `data: ${JSON.stringify({
            id: responseId,
            object: 'chat.completion.chunk',
            created: Math.floor(Date.now() / 1000),
            model: req.body.model || 'unknown',
            choices: [
              {
                index: 0,
                delta: {
                  content: errorMessage,
                },
              },
            ],
          })}\n\n`
        );
        res.write('data: [DONE]\n\n');
        res.end();
      } else {
        // 非流式响应格式的错误
        // 添加清晰的错误提示
        const errorMessage = `⚠️ 请求失败 ⚠️\n\n错误：${errorText}，请稍后重试。\n\n${error.message || ''}`;
        res.json({
          id: `chatcmpl-${uuidv4()}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: req.body.model || 'unknown',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: errorMessage,
              },
              finish_reason: 'stop',
            },
          ],
          usage: {
            prompt_tokens: 0,
            completion_tokens: 0,
            total_tokens: 0,
          },
        });
      }
    }
  }
});

// 触发Cookie刷新
router.post("/refresh-cookies", async (req, res) => {
  try {
    // 如果已经有刷新进程在运行，则返回错误
    if (refreshStatus.isRunning) {
      return res.status(409).json({
        success: false,
        message: '已有刷新进程在运行，请等待完成后再试'
      });
    }
    
    // 获取请求参数
    const apiKey = req.query.apiKey || '';
    
    // 重置刷新状态
    refreshStatus = {
      isRunning: true,
      status: 'running',
      message: '正在启动刷新进程...',
      startTime: new Date(),
      endTime: null,
      error: null
    };
    
    console.log(`收到刷新Cookie请求，API Key: ${apiKey || '所有'}`);
    
    // 构建命令行参数
    const args = [];
    if (apiKey) {
      args.push(apiKey);
    }
    
    // 获取auto-refresh-cookies.js的绝对路径
    const scriptPath = path.resolve(__dirname, '../../auto-refresh-cookies.js');
    
    // 启动子进程执行刷新脚本
    const refreshProcess = spawn('node', [scriptPath, ...args], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    
    // 收集输出
    let output = '';
    
    refreshProcess.stdout.on('data', (data) => {
      const text = data.toString();
      output += text;
      console.log(`刷新进程输出: ${text}`);
      
      // 更新状态消息
      if (text.includes('开始自动刷新')) {
        refreshStatus.message = '正在刷新Cookie...';
      } else if (text.includes('刷新结果:')) {
        refreshStatus.message = text.trim();
      }
    });
    
    refreshProcess.stderr.on('data', (data) => {
      const text = data.toString();
      output += text;
      console.error(`刷新进程错误: ${text}`);
      
      // 更新错误信息
      refreshStatus.error = text.trim();
      refreshStatus.message = `发生错误: ${text.trim()}`;
    });
    
    refreshProcess.on('close', (code) => {
      console.log(`刷新进程退出，代码: ${code}`);
      
      refreshStatus.isRunning = false;
      refreshStatus.endTime = new Date();
      
      if (code === 0) {
        refreshStatus.status = 'completed';
        
        // 提取成功信息
        const successMatch = output.match(/成功刷新 (\d+) 个/);
        if (successMatch) {
          refreshStatus.message = `成功刷新 ${successMatch[1]} 个API Key的Cookie`;
        } else {
          refreshStatus.message = '刷新完成';
        }
        
        // 子进程执行完成后，重新初始化API Keys来加载新的Cookie
        try {
          const keyManager = require('../utils/keyManager');
          console.log('子进程刷新Cookie完成，重新初始化主进程中的API Keys...');
          keyManager.initializeApiKeys();
          console.log('主进程API Keys重新加载完成');
        } catch (initError) {
          console.error('重新初始化API Keys失败:', initError);
        }
      } else {
        refreshStatus.status = 'failed';
        refreshStatus.message = refreshStatus.error || '刷新失败，请查看服务器日志';
      }
    });
    
    // 立即返回响应，不等待刷新完成
    return res.json({
      success: true,
      message: '刷新请求已接受，正在后台处理'
    });
  } catch (error) {
    console.error('触发刷新Cookie失败:', error);
    
    // 更新刷新状态
    refreshStatus.isRunning = false;
    refreshStatus.status = 'failed';
    refreshStatus.endTime = new Date();
    refreshStatus.error = error.message;
    refreshStatus.message = `触发刷新失败: ${error.message}`;
    
    return res.status(500).json({
      success: false,
      message: `触发刷新失败: ${error.message}`
    });
  }
});

// 查询Cookie刷新状态
router.get("/refresh-status", (req, res) => {
  try {
    // 返回当前刷新状态
    return res.json({
      success: true,
      data: {
        ...refreshStatus,
        isRunning: refreshStatus.isRunning || false,
        status: refreshStatus.status || 'unknown',
        message: refreshStatus.message || '未触发刷新',
        startTime: refreshStatus.startTime || null,
        endTime: refreshStatus.endTime || null
      }
    });
  } catch (error) {
    console.error('获取刷新状态失败:', error);
    return res.status(500).json({
      success: false,
      message: `获取刷新状态失败: ${error.message}`
    });
  }
});

// 在文件末尾添加错误处理函数
function handleCursorError(errorStr, bearerToken, originalAuthToken) {
  let message = '';
  let shouldRemoveCookie = false;
  
  if (errorStr.includes('Not logged in')) {
    // 更明确的错误日志
    if (originalAuthToken === bearerToken) {
      console.error(`检测到API Key "${bearerToken}" 中没有可用Cookie，正在尝试以向后兼容模式使用API Key本身`);
      message = `错误：API Key "${bearerToken}" 中没有可用的Cookie。请添加有效的Cookie到此API Key，或使用其他有效的API Key。\n\n详细信息：${errorStr}`;
    } else {
      console.error('检测到无效cookie:', originalAuthToken);
      message = `错误：Cookie无效或已过期，请更新Cookie。\n\n详细信息：${errorStr}`;
    }
    shouldRemoveCookie = true;
  } else if (errorStr.includes('You\'ve reached your trial request limit') || errorStr.includes('Free User Usage Limit Reached') || errorStr.includes('ERROR_FREE_USER_USAGE_LIMIT')) {
    console.error('检测到额度用尽cookie:', originalAuthToken);
    message = `错误：Cookie使用额度已用完，请更换Cookie或等待刷新。\n\n详细信息：${errorStr}`;
    shouldRemoveCookie = true;
  } else if (errorStr.includes('resource_exhausted') || errorStr.includes('ERROR_RATE_LIMITED_CHANGEABLE') || errorStr.includes('You\'ve hit your usage limit')) {
    // 处理 resource_exhausted 错误（使用额度耗尽）
    console.error('检测到使用额度耗尽错误，Cookie额度已用完:', originalAuthToken);
    message = `错误：Cookie的使用额度已耗尽，将自动移除并尝试下一个Cookie。\n\n详细信息：${errorStr}`;
    shouldRemoveCookie = true;
  } else if (errorStr.includes('User is unauthorized')) {
    console.error('检测到未授权cookie:', originalAuthToken);
    message = `错误：Cookie已被封禁或失效，请更换Cookie。\n\n详细信息：${errorStr}`;
    shouldRemoveCookie = true;
  } else if (errorStr.includes('unauthenticated') || errorStr.includes('ERROR_UNAUTHORIZED') || errorStr.includes('Unauthorized request')) {
    // 处理 unauthenticated 和 ERROR_UNAUTHORIZED 错误
    console.error('检测到认证失败cookie:', originalAuthToken);
    message = `错误：Cookie认证失败，可能已被封禁或失效，将自动移除并尝试下一个Cookie。\n\n详细信息：${errorStr}`;
    shouldRemoveCookie = true;
  } else if (errorStr.includes('suspicious activity checks') || errorStr.includes('suspicious activity from your account')) {
    console.error('检测到可疑活动错误，Cookie被封禁:', originalAuthToken);
    message = `错误：Cookie因检测到可疑活动被封禁，将自动移除并尝试下一个Cookie。\n\n详细信息：${errorStr}`;
    shouldRemoveCookie = true;
  } else if (errorStr.includes('Too many computers')) {
    console.error('检测到账户暂时被封禁:', originalAuthToken);
    message = `错误：账户因在多台设备登录而暂时被封禁，请稍后再试或更换账户。\n\n详细信息：${errorStr}`;
    shouldRemoveCookie = true;
  } else if (errorStr.includes('Login expired') || errorStr.includes('login expired')) {
    console.error('检测到登录过期cookie:', originalAuthToken);
    message = `错误：Cookie登录已过期，请更新Cookie。\n\n详细信息：${errorStr}`;
    shouldRemoveCookie = true;
  } else {
    // 非Cookie相关错误
    console.error('检测到其他错误:', errorStr);
    message = `错误：请求失败。\n\n详细信息：${errorStr}`;
    shouldRemoveCookie = false;
  }
  
  return {
    message,
    shouldRemoveCookie
  };
}

module.exports = router;
