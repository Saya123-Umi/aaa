const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const $root = require('../proto/message.js');
const sharp = require('sharp'); // 引入 sharp

async function generateCursorBody(messages, modelName, deviceInfo = null) { // 改为 async 函数，添加 deviceInfo 参数

  const instruction = messages
    .filter(msg => msg.role === 'system')
    .map(msg => msg.content)
    .join('\n')

  const nonSystemMessages = messages.filter(msg => msg.role !== 'system');
  const lastMessageIndex = nonSystemMessages.length - 1;

  // 使用 Promise.all 配合 async flatMap 回调来正确处理异步图片压缩
  const formattedMessages = (await Promise.all(nonSystemMessages
    .flatMap(async (msg, msgIndex) => { // 回调改为 async
      console.log(`[generateCursorBody] Processing message index: ${msgIndex} (filtered), role: ${msg.role}`);
      
      let messageContent = '';
      const imagePayloads = []; // 用于存储当前消息解码并处理后的所有图片

      // 提取文本和图片数据
      if (Array.isArray(msg.content)) {
        console.log(`[generateCursorBody] Message ${msgIndex} content is an array with ${msg.content.length} items.`);
        // 使用 for...of 循环并 await 图片处理
        for (const item of msg.content) {
          if (item.type === 'text') {
            messageContent += (messageContent ? '\n' : '') + item.text;
          } else if (item.type === 'image_url' && item.image_url && item.image_url.url) {
            // 只有最后一条消息才处理图片
            if (msgIndex === lastMessageIndex) {
              const imageUrl = item.image_url.url;
              if (imageUrl.startsWith('data:image/')) {
                try {
                  const base64Data = imageUrl.split(',')[1];
                  if (base64Data) {
                    let imageBuffer = Buffer.from(base64Data, 'base64');
                    console.log(`[generateCursorBody] Message ${msgIndex} (Last Message): Decoded Base64 image. Original size: ${imageBuffer.length} bytes (${(imageBuffer.length / (1024*1024)).toFixed(2)} MB)`);
                    
                    // --- 添加图片压缩 (不调整尺寸, await) ---
                    try {
                      const processedImageBuffer = await sharp(imageBuffer) // 使用 await
                        // .resize({ width: 1568, height: 1568, fit: 'inside', withoutEnlargement: true }) // 移除 resize
                        .webp({ quality: 50 }) // 使用 WebP 格式，质量 50
                        .toBuffer();
                      
                      console.log(`[generateCursorBody] Message ${msgIndex} (Last Message): Image compressed to WebP (quality 50) without resizing. New size: ${processedImageBuffer.length} bytes (${(processedImageBuffer.length / (1024*1024)).toFixed(2)} MB)`);
                      imagePayloads.push({ data: processedImageBuffer }); // 收集处理后的图片
                    } catch (compressError) {
                      console.error("[generateCursorBody] Error processing image with sharp:", compressError);
                      messageContent += (messageContent ? '\n' : '') + `[Image processing failed for ${imageUrl.substring(0,30)}...]`;
                    }
                    // --- 图片处理结束 ---
                  }
                } catch (e) {
                  console.error("[generateCursorBody] Error decoding base64 image data for last message:", e);
                  messageContent += (messageContent ? '\n' : '') + `[Image URL (decode error): ${imageUrl.substring(0, 50)}...]`;
                }
              } else {
                // 对于外部URL，暂时作为文本附加
                messageContent += (messageContent ? '\n' : '') + `[Image URL: ${imageUrl}]`;
              }
            } else {
              // 如果不是最后一条消息，只记录文本，忽略图片URL
              if (item.type === 'image_url') {
                 messageContent += (messageContent ? '\n' : '') + `[Image omitted in history]`;
              }
            }
          }
        } // 结束 for (const item of msg.content)
      } else if (typeof msg.content === 'string') {
        messageContent = msg.content;
      } else {
        // 如果 content 不是数组也不是字符串，尝试转为字符串，或记录错误
        console.warn(`[generateCursorBody] Unexpected content type for message: ${typeof msg.content}. Converting to string.`);
        messageContent = String(msg.content);
      }

      // --- 生成 Message 对象 ---
      const generatedMessages = [];
      
      if (msgIndex !== lastMessageIndex) {
        // 对于历史消息，只生成一个文本消息
        generatedMessages.push({
          content: messageContent,
          role: msg.role === 'user' ? 1 : 2,
          messageId: uuidv4(),
          ...(msg.role === 'user' ? { chatModeEnum: 1 } : {})
        });
      } else {
        // 对于最后一条消息，将其拆分成多个 Message 对象
        // 1. 第一个 Message 包含文本和第一张图片（如果有）
        const firstMsgData = {
          content: messageContent,
          role: 1, // 假设最后一条总是 user
          messageId: uuidv4(),
          chatModeEnum: 1
        };
        if (imagePayloads.length > 0) {
          firstMsgData.image = imagePayloads[0]; // 使用处理后的第一个图片 payload
          console.log(`[generateCursorBody] Attaching first processed image (size: ${imagePayloads[0].data.length}) to the main part of the last message.`);
        }
        generatedMessages.push(firstMsgData);

        // 2. 为剩余的图片生成单独的 Message 对象
        for (let i = 1; i < imagePayloads.length; i++) {
          console.log(`[generateCursorBody] Creating separate message for additional processed image ${i+1} (size: ${imagePayloads[i].data.length}).`);
          generatedMessages.push({
            content: "", // 后续图片消息文本为空
            role: 1, // 保持 user 角色
            messageId: uuidv4(),
            chatModeEnum: 1,
            image: imagePayloads[i] // 使用处理后的对应图片 payload
          });
        }
      }
      
      return generatedMessages; // flatMap 会将这个数组展平
    })
  )).flat(); // 使用 Promise.all 等待所有 async 回调完成，然后展平结果

  console.log(`[generateCursorBody] Total formatted messages to be sent: ${formattedMessages.length}`);

  const messageIds = formattedMessages.map(msg => {
    const { role, messageId, summaryId } = msg;
    return summaryId ? { role, messageId, summaryId } : { role, messageId };
  });

  const body = {
    request:{
      messages: formattedMessages,
      unknown2: 1,
      instruction: {
        instruction: instruction
      },
      unknown4: 1,
      model: {
        name: modelName,
        empty: '',
      },
      webTool: "",
      unknown13: 1,
      cursorSetting: {
        name: "cursor\\aisettings",
        unknown3: "",
        unknown6: {
          unknwon1: "",
          unknown2: ""
        },
        unknown8: 1,
        unknown9: 1
      },
      unknown19: 1,
      //unknown22: 1,
      conversationId: uuidv4(),
      metadata: deviceInfo ? deviceInfo.metadata : {
        // 如果没有提供 deviceInfo，使用默认值作为后备
        os: "win32",
        arch: "x64",
        version: "10.0.22631",
        path: "C:\\Program Files\\PowerShell\\7\\pwsh.exe",
        timestamp: new Date().toISOString(),
      },
      unknown27: 0,
      //unknown29: "",
      messageIds: messageIds,
      largeContext: 0,
      unknown38: 0,
      chatModeEnum: 1,
      unknown47: "",
      unknown48: 0,
      unknown49: 0,
      unknown51: 0,
      unknown53: 1,
      chatMode: "Ask"
    }
  };

  const errMsg = $root.StreamUnifiedChatWithToolsRequest.verify(body);
  if (errMsg) throw Error(errMsg);
  const instance = $root.StreamUnifiedChatWithToolsRequest.create(body);
  let buffer = $root.StreamUnifiedChatWithToolsRequest.encode(instance).finish();
  let magicNumber = 0x00
  if (formattedMessages.length >= 3){
    buffer = zlib.gzipSync(buffer)
    magicNumber = 0x01
  }

  const finalBody = Buffer.concat([
    Buffer.from([magicNumber]),
    Buffer.from(buffer.length.toString(16).padStart(8, '0'), 'hex'),
    buffer
  ])

  console.log(`[generateCursorBody] Total finalBody size to be sent: ${finalBody.length} bytes (${(finalBody.length / (1024*1024)).toFixed(2)} MB)`);
  return finalBody
}

function chunkToUtf8String(chunk) {
  const results = []
  const errorResults = { hasError: false, errorMessage: '' }
  const buffer = Buffer.from(chunk, 'hex');
  //console.log("Chunk buffer:", buffer.toString('hex'))

  try {
    for(let i = 0; i < buffer.length; i++){
      const magicNumber = parseInt(buffer.subarray(i, i + 1).toString('hex'), 16)
      const dataLength = parseInt(buffer.subarray(i + 1, i + 5).toString('hex'), 16)
      const data = buffer.subarray(i + 5, i + 5 + dataLength)
      //console.log("Parsed buffer:", magicNumber, dataLength, data.toString('hex'))

      if (magicNumber == 0 || magicNumber == 1) {
        const gunzipData = magicNumber == 0 ? data : zlib.gunzipSync(data)
        const response = $root.StreamUnifiedChatWithToolsResponse.decode(gunzipData);
        const thinking = response?.message?.thinking?.content
        if (thinking !== undefined){
            results.push(thinking);
            //console.log(thinking);
        }

        const content = response?.message?.content
        if (content !== undefined){
          results.push(content)
          //console.log(content)
        }
        
      }
      else if (magicNumber == 2 || magicNumber == 3) { 
        // Json message
        const gunzipData = magicNumber == 2 ? data : zlib.gunzipSync(data)
        const utf8 = gunzipData.toString('utf-8')
        const message = JSON.parse(utf8)

        if (message != null && (typeof message !== 'object' || 
          (Array.isArray(message) ? message.length > 0 : Object.keys(message).length > 0))){
            //results.push(utf8)
            console.error(utf8)
            
            // 检查是否为错误消息
            if (message && message.error) {
              errorResults.hasError = true;
              errorResults.errorMessage = utf8;
            }
        }
      }
      else {
        //console.log('Unknown magic number when parsing chunk response: ' + magicNumber)
      }

      i += 5 + dataLength - 1
    }
  } catch (err) {
    console.log('Error parsing chunk response:', err)
  }

  // 如果存在错误，返回错误对象
  if (errorResults.hasError) {
    return { error: errorResults.errorMessage };
  }

  return results.join('')
}

function generateHashed64Hex(input, salt = '') {
  const hash = crypto.createHash('sha256');
  hash.update(input + salt);
  return hash.digest('hex');
}

function obfuscateBytes(byteArray) {
  let t = 165;
  for (let r = 0; r < byteArray.length; r++) {
    byteArray[r] = (byteArray[r] ^ t) + (r % 256);
    t = byteArray[r];
  }
  return byteArray;
}

function generateCursorChecksum(token) {
  const machineId = generateHashed64Hex(token, 'machineId');
  const macMachineId = generateHashed64Hex(token, 'macMachineId');

  const timestamp = Math.floor(Date.now() / 1e6);
  const byteArray = new Uint8Array([
    (timestamp >> 40) & 255,
    (timestamp >> 32) & 255,
    (timestamp >> 24) & 255,
    (timestamp >> 16) & 255,
    (timestamp >> 8) & 255,
    255 & timestamp,
  ]);

  const obfuscatedBytes = obfuscateBytes(byteArray);
  const encodedChecksum = Buffer.from(obfuscatedBytes).toString('base64');

  return `${encodedChecksum}${machineId}/${macMachineId}`;
}

module.exports = {
  generateCursorBody,
  chunkToUtf8String,
  generateHashed64Hex,
  generateCursorChecksum
};
