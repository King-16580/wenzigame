@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 墨墨识字岛
node server.mjs
if errorlevel 1 (
  echo.
  echo 启动失败：请确认已经安装 Node.js（https://nodejs.org）。
  echo 也可以直接双击 index.html 打开游戏。
  pause
)
