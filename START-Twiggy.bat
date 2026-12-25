@echo off
cd /d %~dp0backend
echo Twiggy Genie start ho raha hai...
echo Frontend folder: ..\frontend   Backend folder: backend\src
if not exist node_modules (
  echo Pehli baar hai, backend me npm install chal raha hai...
  call npm install
)
start "Twiggy Genie Backend" cmd /k "npm start"
timeout /t 3 /nobreak >nul
start http://localhost:3000
echo Browser khul gaya. Backend wali kaali window band mat karna.
echo Login: demo@twiggy.in / demo1234
pause
