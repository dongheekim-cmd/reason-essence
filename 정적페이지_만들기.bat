@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js가 설치되어 있지 않습니다.
  echo https://nodejs.org 에서 LTS 버전을 설치하거나, Claude에게 정적 페이지 갱신을 요청하세요.
  pause
  exit /b 1
)
node tools\build-static.js
echo.
echo GitHub Desktop에서 바뀐 파일을 확인한 뒤 Commit - Push origin 하세요.
pause
