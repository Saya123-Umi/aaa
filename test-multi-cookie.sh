#!/bin/bash

# 设置API Key和服务器URL
API_KEY="your-api-key-here"  # 替换为您的API Key
SERVER_URL="http://localhost:3010"

# 测试消息
MESSAGES='[{"role":"system","content":"你是一个有用的AI助手"},{"role":"user","content":"请写一个简短的故事，并在开头注明你是由哪个Cookie生成的内容"}]'

# 颜色
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}===== 多Cookie模式测试脚本 =====${NC}"
echo ""

# 测试1: 单Cookie模式
echo -e "${GREEN}测试1: 单Cookie模式${NC}"
echo "发送请求..."

curl -s -X POST "$SERVER_URL/v1/chat/completions" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d "{
    \"model\": \"gpt-4o\",
    \"messages\": $MESSAGES,
    \"stream\": false
  }" | jq '.choices[0].message.content'

echo ""
echo "--------------------------------"
echo ""

# 测试2: 多Cookie模式 (请求体参数)
echo -e "${GREEN}测试2: 多Cookie模式 (请求体参数)${NC}"
echo "发送请求..."

curl -s -X POST "$SERVER_URL/v1/chat/completions" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d "{
    \"model\": \"gpt-4o\",
    \"messages\": $MESSAGES,
    \"stream\": false,
    \"multi_cookie\": true
  }" | jq '.choices[0].message.content'

echo ""
echo "--------------------------------"
echo ""

# 测试3: 多Cookie模式 (查询参数)
echo -e "${GREEN}测试3: 多Cookie模式 (查询参数)${NC}"
echo "发送请求..."

curl -s -X POST "$SERVER_URL/v1/chat/completions?multi_cookie=true" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d "{
    \"model\": \"gpt-4o\",
    \"messages\": $MESSAGES,
    \"stream\": false
  }" | jq '.choices[0].message.content'

echo ""
echo -e "${BLUE}===== 测试完成 =====${NC}"