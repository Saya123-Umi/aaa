@echo off
chcp 65001 >nul
title Cursor API 启动器
color 0A

:: 强制延迟，防止立即闪退
ping 127.0.0.1 -n 2 > nul

:: 创建基本配置文件
if not exist ".env" (
  echo 创建配置文件...
  echo PORT=3010>.env
  echo API_KEYS={}>>.env
  echo ROTATION_STRATEGY=round-robin>>.env
  echo ENABLE_AUTO_REFRESH=false>>.env
)

:: 检查Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
  echo Node.js未安装，请先安装Node.js
  echo 下载地址: https://nodejs.org/
  pause
  exit
)

:: 安装依赖
if not exist "node_modules" (
  echo 安装依赖，请等待...
  call npm install
)

:: 启动服务
echo.
echo 正在启动服务，请稍候...
echo 服务将在 http://localhost:3010 运行
echo.

cmd /k npm start 