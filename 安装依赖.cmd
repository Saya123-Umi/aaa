@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo.
echo ====================================
echo   Cursor To OpenAI 依赖检查工具
echo ====================================
echo.

:: 检查Node.js是否已安装
echo 正在检查 Node.js 安装状态...
node --version >nul 2>&1
if %errorlevel% neq 0 (
  echo [错误] 未检测到 Node.js 安装
  echo 请访问 https://nodejs.org/zh-cn/ 下载并安装最新版本的 Node.js
  echo 安装完成后重新运行此脚本
  goto :END
) else (
  for /f "tokens=*" %%i in ('node --version') do set NODE_VERSION=%%i
  echo [成功] 已安装 Node.js !NODE_VERSION!
)

:: 检查npm是否正常
echo 正在检查 npm 状态...
npm --version >nul 2>&1
if %errorlevel% neq 0 (
  echo [错误] npm 命令无效，Node.js 安装可能损坏
  echo 请重新安装 Node.js 后再运行此脚本
  goto :END
) else (
  for /f "tokens=*" %%i in ('npm --version') do set NPM_VERSION=%%i
  echo [成功] npm 版本: !NPM_VERSION!
)

:: 检查项目文件完整性
echo 正在检查项目文件...
if not exist "package.json" (
  echo [错误] 未找到 package.json 文件
  echo 请确保在正确的项目目录中运行此脚本
  goto :END
)

if not exist "src" (
  echo [错误] 未找到 src 目录
  echo 项目文件不完整，请确保所有文件已正确解压或克隆
  goto :END
)

echo [成功] 项目文件检查通过

:: 检查.env文件
echo 正在检查环境配置文件...
if not exist ".env" (
  echo [警告] 未找到 .env 文件，将创建基本配置
  echo # 服务器监听端口 > .env
  echo PORT=3010 >> .env
  echo # API密钥与Cookie映射关系（JSON格式）：{"自定义API密钥": "对应的Cursor Cookie值"} >> .env
  echo API_KEYS={} >> .env
  echo # Cookie轮询策略：random(随机)或round-robin(轮询) >> .env
  echo ROTATION_STRATEGY=round-robin >> .env
  echo # 是否启用自动刷新Cookie功能：true(启用)或false(禁用) >> .env
  echo ENABLE_AUTO_REFRESH=false >> .env
  echo [成功] 已创建基本的 .env 配置文件
) else (
  echo [成功] .env 文件已存在
)

:: 安装项目依赖
echo 正在检查项目依赖...
if not exist "node_modules" (
  echo 项目依赖尚未安装，正在安装...
  npm install
  if %errorlevel% neq 0 (
    echo [错误] 依赖安装失败
    echo 请尝试手动运行以下命令:
    echo npm install
    goto :END
  ) else (
    echo [成功] 依赖安装完成
  )
) else (
  echo [成功] 项目依赖已安装
)

:: 检查特定关键依赖是否已正确安装
echo 正在验证关键依赖...
if not exist "node_modules\express" (
  echo [警告] 检测到依赖不完整，尝试修复...
  npm install
  if %errorlevel% neq 0 (
    echo [错误] 依赖修复失败
    echo 请尝试删除 node_modules 文件夹后重新运行此脚本:
    echo rmdir /s /q node_modules
    echo npm install
    goto :END
  ) else (
    echo [成功] 依赖修复完成
  )
) else (
  echo [成功] 关键依赖验证通过
)

:: 所有检查通过，提示运行项目
echo.
echo ====================================
echo       所有依赖检查及安装完成
echo ====================================
echo.
echo 您可以使用以下命令启动项目:
echo.
echo   npm start
echo.
echo 服务将在 http://localhost:3010 运行
echo.
echo 注意: 使用前请确保在 .env 文件中配置了有效的 Cookie
echo.

:END
pause 