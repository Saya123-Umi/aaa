// 测试多Cookie模式的脚本
const axios = require('axios');

// 配置
const config = {
  apiUrl: 'http://localhost:3010/v1/chat/completions',
  apiKey: 'your-api-key-here', // 替换为您的API密钥
  model: 'gpt-4o', // 或其他您配置的模型
};

// 测试消息
const messages = [
  { role: 'system', content: '你是一个有用的AI助手' },
  { role: 'user', content: '请写一个简短的故事，并在开头注明你是由哪个Cookie生成的内容' }
];

// 常规模式请求 (单Cookie)
async function testSingleCookie() {
  console.log('===== 测试单Cookie模式 =====');
  try {
    const response = await axios.post(config.apiUrl, {
      model: config.model,
      messages: messages,
      stream: false
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`
      }
    });

    console.log('单Cookie模式响应:');
    console.log(response.data.choices[0].message.content);
    console.log('\n');
  } catch (error) {
    console.error('单Cookie模式请求失败:', error.message);
    if (error.response) {
      console.error('错误详情:', error.response.data);
    }
  }
}

// 多Cookie模式请求
async function testMultiCookie() {
  console.log('===== 测试多Cookie模式 =====');
  try {
    const response = await axios.post(config.apiUrl, {
      model: config.model,
      messages: messages,
      stream: false,
      multi_cookie: true  // 启用多Cookie模式
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`
      }
    });

    console.log('多Cookie模式响应:');
    console.log(response.data.choices[0].message.content);
    console.log('\n');
  } catch (error) {
    console.error('多Cookie模式请求失败:', error.message);
    if (error.response) {
      console.error('错误详情:', error.response.data);
    }
  }
}

// 查询参数方式的多Cookie模式请求
async function testMultiCookieWithQueryParam() {
  console.log('===== 测试查询参数多Cookie模式 =====');
  try {
    const response = await axios.post(`${config.apiUrl}?multi_cookie=true`, {
      model: config.model,
      messages: messages,
      stream: false
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`
      }
    });

    console.log('查询参数多Cookie模式响应:');
    console.log(response.data.choices[0].message.content);
    console.log('\n');
  } catch (error) {
    console.error('查询参数多Cookie模式请求失败:', error.message);
    if (error.response) {
      console.error('错误详情:', error.response.data);
    }
  }
}

// 执行测试
async function runTests() {
  // 确保您的API Key关联了至少两个有效的Cookie
  await testSingleCookie();
  await testMultiCookie();
  await testMultiCookieWithQueryParam();
}

runTests().catch(console.error);