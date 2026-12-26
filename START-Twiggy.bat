@echo off
setlocal EnableExtensions
title Twiggy Genie Start
cd /d "%~dp0"
if errorlevel 1 (
  echo Galti: Twiggy-Genie folder nahi mila.
  pause
  exit /b 1
)
echo ============================================
echo Twiggy Genie start ho raha hai...
echo Backend:  backend folder, npm run dev, http://127.0.0.1:3000
echo Frontend: frontend folder, npm run dev, http://127.0.0.1:5173
echo Version: 2026-12-26.21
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
if not exist "backend\node_modules\express\package.json" (
  echo Pehli baar hai, backend me npm install chal raha hai...
  pushd backend
  call npm install
  if errorlevel 1 (
    echo Galti: backend npm install fail ho gaya. Internet check karke dobara chalao.
    popd
    pause
    exit /b 1
  )
  popd
)
if not exist "frontend\node_modules\vite\package.json" (
  echo Pehli baar hai, frontend me npm install chal raha hai...
  pushd frontend
  call npm install
  if errorlevel 1 (
    echo Galti: frontend npm install fail ho gaya. Internet check karke dobara chalao.
    popd
    pause
    exit /b 1
  )
  popd
)
powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:3000/api/health; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 (
  powershell -NoProfile -Command "try { $r=Invoke-RestMethod -TimeoutSec 2 http://127.0.0.1:3000/api/health; if ($r.version -eq '2026-12-26.21') { exit 0 } else { exit 1 } } catch { exit 1 }"
  if errorlevel 1 (
    echo Purana backend chal raha hai. Backend wali kaali window band karke START-Twiggy.bat phir chalao.
    pause
    exit /b 1
  )
  echo Backend pehle se chal raha hai, Version 2026-12-26.21 sahi hai.
  goto frontend
)
echo Backend wali kaali window khul rahi hai, use band mat karna.
start "Twiggy Backend - npm run dev - band mat karna" cmd /k "cd /d ""%~dp0backend"" && npm run dev"
echo Backend ready hone ka wait kar raha hu...
set /a tries=0
:waitbackend
set /a tries+=1
powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:3000/api/health; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 goto frontend
if %tries% GEQ 30 goto backendfailed
timeout /t 1 /nobreak >nul
goto waitbackend
:backendfailed
echo.
echo Galti: Backend 30 second me ready nahi hua.
echo Backend wali kaali window me jo error likha hai, uska screenshot bhejo.
pause
exit /b 1
:frontend
powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:5173/; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 (
  echo Frontend pehle se chal raha hai.
  goto openbrowser
)
echo Frontend wali kaali window khul rahi hai, use band mat karna.
start "Twiggy Frontend - npm run dev - band mat karna" cmd /k "cd /d ""%~dp0frontend"" && npm run dev"
echo Frontend ready hone ka wait kar raha hu...
set /a tries=0
:waitfrontend
set /a tries+=1
powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:5173/; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 goto openbrowser
if %tries% GEQ 30 goto frontendfailed
timeout /t 1 /nobreak >nul
goto waitfrontend
:frontendfailed
echo.
echo Galti: Frontend 30 second me ready nahi hua.
echo Frontend wali kaali window me jo error likha hai, uska screenshot bhejo.
pause
exit /b 1
:openbrowser
echo Dono ready hain. Browser khul raha hai... Login page par hara Backend is running dikhna chahiye.
start "" http://127.0.0.1:5173
echo.
echo Website: http://127.0.0.1:5173
echo Login: demo@twiggy.in / demo1234
echo Backend aur Frontend wali dono kaali window band mat karna.
pause
endlocal
