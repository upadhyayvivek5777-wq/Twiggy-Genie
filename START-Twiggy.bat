@echo off
setlocal EnableExtensions
title Twiggy Genie Start
cd /d "%~dp0backend"
if errorlevel 1 (
  echo Galti: backend folder nahi mila.
  echo Twiggy-Genie folder ke andar wali START-Twiggy.bat chalao.
  pause
  exit /b 1
)
echo ============================================
echo Twiggy Genie start ho raha hai...
echo Frontend folder: ..\frontend
echo Backend folder:  backend\src
echo Version: 2026-12-25.2
echo ============================================
where node >nul 2>&1
if errorlevel 1 (
  echo Galti: Node.js nahi mila.
  echo Pehle Node.js install karo: https://nodejs.org
  pause
  exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
  echo Galti: npm nahi mila. Node.js dobara install karo.
  pause
  exit /b 1
)
if not exist "node_modules\express\package.json" (
  echo Pehli baar hai, backend me npm install chal raha hai...
  echo Internet chahiye, 1-2 minute lag sakta hai.
  call npm install
  if errorlevel 1 (
    echo Galti: npm install fail ho gaya. Internet check karke dobara chalao.
    pause
    exit /b 1
  )
)
powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:3000/api/health; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 (
  echo Backend pehle se chal raha hai.
  goto openbrowser
)
echo Backend wali kaali window khul rahi hai, use band mat karna.
start "Twiggy Genie Backend - band mat karna" cmd /k "cd /d ""%~dp0backend"" && npm start"
echo Backend ready hone ka wait kar raha hu...
set /a tries=0
:waitloop
set /a tries+=1
powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:3000/api/health; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 goto openbrowser
if %tries% GEQ 30 goto failed
timeout /t 1 /nobreak >nul
goto waitloop
:failed
echo.
echo Galti: Backend 30 second me ready nahi hua.
echo Backend wali kaali window me jo error likha hai, uska screenshot bhejo.
echo Agar port 3000 par kuch aur chal raha hai, use band karke dobara chalao.
pause
exit /b 1
:openbrowser
echo Backend ready hai. Browser khul raha hai...
start "" http://127.0.0.1:3000
echo.
echo Login: demo@twiggy.in / demo1234
echo Backend wali kaali window band mat karna.
pause
endlocal
