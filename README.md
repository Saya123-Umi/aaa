# Cursor To OpenAI API

这是一个将 Cursor 转换为 OpenAI API 的服务，允许您通过标准 OpenAI API 接口使用 Cursor 功能。

## 功能特点

- 将自定义 API Key 映射到 Cursor Cookie
- 支持多个 Cookie 轮询使用
- 内置 Web 管理界面，方便管理 API Key 和 Cookie
- 自动检测和移除无效的 Cookie
- 支持 API 密钥与 Cookie 的高效管理

## 快速开始

1. 运行 `check-dependencies.cmd` 检查并安装依赖（如果此文件打开闪退，请直接运行下一步）
2. 运行 `启动项目.cmd` 启动服务（此文件包含自动依赖检查功能）
3. 使用 `添加API密钥.cmd` 添加您的 API 密钥和 Cursor Cookie
4. 访问 http://localhost:3010 进入管理界面

### 如遇CMD脚本闪退问题

如果启动脚本闪退，请使用以下命令行方式启动：
1. 按 Win+R，输入 cmd 打开命令提示符
2. 导航到项目目录：`cd 项目所在路径`
3. 安装依赖：`npm install`
4. 启动服务：`npm start`

## 获取 Cursor Cookie

1. 访问 [Cursor](https://cursor.sh) 并登录
2. 打开浏览器开发者工具 (F12)
3. 在应用程序/存储/Cookie 中找到 `WorkosCursorSessionToken` 
4. 复制 Cookie 值 (通常以 "user_" 开头)

## API 端点

服务启动后，可以通过以下端点使用:

- 模型列表: `/v1/models`
- 聊天补全: `/v1/chat/completions`

使用方式与标准 OpenAI API 相同，只需替换基础 URL 为您的服务地址。

## 示例请求

```bash
curl http://localhost:3010/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer 您的自定义API密钥" \
  -d '{
    "model": "gpt-4o",
    "messages": [{"role": "user", "content": "你好，请问你是谁？"}]
  }'
```

## 配置选项

编辑 `.env` 文件可以修改以下配置:

- `PORT`: 服务端口，默认 3010
- `API_KEYS`: API 密钥与 Cookie 的映射关系
- `ROTATION_STRATEGY`: Cookie 轮询策略 (random 或 round-robin)
- `ENABLE_AUTO_REFRESH`: 是否启用自动刷新 Cookie

## 许可证

MIT 