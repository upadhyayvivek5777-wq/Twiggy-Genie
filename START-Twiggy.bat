@echo off
setlocal EnableExtensions
title Twiggy Genie Start - Version 2026-12-26.31
cd /d "%~dp0"
if errorlevel 1 goto wrongfolder
echo ============================================
echo Twiggy Genie start ho raha hai...
echo Version: 2026-12-26.31
echo Backend: http://127.0.0.1:3000
echo Frontend: http://127.0.0.1:5173
echo Dono kaali window band mat karna.
echo ============================================
if not exist "backend\src\server.js" goto wrongfolder
if not exist "frontend\index.html" goto wrongfolder
where node >nul 2>&1
if errorlevel 1 goto nonode
where npm >nul 2>&1
if errorlevel 1 goto nonode
node -e "process.exit(parseInt(process.versions.node.split('.')[0],10)>=18?0:1)"
if errorlevel 1 goto oldnode
for /f "delims=" %%v in ('node --version') do echo Node %%v mil gaya.
call :checkbackenddeps
if errorlevel 1 goto installbackend
goto backenddepsok
:installbackend
echo Backend ke package nahi mile ya kharab hain. npm install chal raha hai, wait karo...
pushd backend
call npm install
if errorlevel 1 goto installfail
popd
call :checkbackenddeps
if errorlevel 1 goto installfail
:backenddepsok
call :checkfrontenddeps
if errorlevel 1 goto installfrontend
goto frontenddepsok
:installfrontend
echo Frontend ke package nahi mile ya kharab hain. npm install chal raha hai, wait karo...
pushd frontend
call npm install
if errorlevel 1 goto installfail
popd
call :checkfrontenddeps
if errorlevel 1 goto installfail
:frontenddepsok
call :backendhealth
if not errorlevel 1 goto backendready
call :portbusy 3000
if not errorlevel 1 goto backendportbusy
echo Backend wali kaali window khul rahi hai, use band mat karna.
start "Twiggy Backend - band mat karna" /d "%~dp0backend" cmd /k npm run dev
echo Backend ready hone ka wait kar raha hu. MongoDB slow ho to 10 second lag sakta hai...
set /a tries=0
:waitbackend
set /a tries+=1
call :backendhealth
if not errorlevel 1 goto backendready
if %tries% GEQ 45 goto backendfailed
timeout /t 1 /nobreak >nul
goto waitbackend
:backendready
echo Backend ready hai. Version 2026-12-26.31 sahi hai.
call :frontendhealth
if not errorlevel 1 goto frontendready
call :portbusy 5173
if not errorlevel 1 goto frontendportbusy
echo Frontend wali kaali window khul rahi hai, use band mat karna.
start "Twiggy Frontend - band mat karna" /d "%~dp0frontend" cmd /k npm run dev
echo Frontend ready hone ka wait kar raha hu...
set /a tries=0
:waitfrontend
set /a tries+=1
call :frontendhealth
if not errorlevel 1 goto frontendready
if %tries% GEQ 45 goto frontendfailed
timeout /t 1 /nobreak >nul
goto waitfrontend
:frontendready
echo Frontend ready hai.
echo Browser khul raha hai. Login page par hara Backend is running dikhna chahiye.
start "" http://127.0.0.1:5173
echo.
echo SAB READY HAI.
echo Website: http://127.0.0.1:5173
echo Demo login: demo@twiggy.in / demo1234
echo Backend aur Frontend wali dono kaali window band mat karna.
echo Ye START wali window band kar sakte ho.
pause
exit /b 0
:oldbackend
echo.
echo Galti: Purana Twiggy backend chal raha hai, naya Version 2026-12-26.31 nahi hai.
echo Pehle saari purani Twiggy wali kaali window band karo.
echo Phir git pull origin main karke START-Twiggy.bat ek baar phir chalao.
echo Screenshot me ye line dikhni chahiye: Version: 2026-12-26.31
pause
exit /b 1
:oldfrontend
echo.
echo Galti: Purana Twiggy frontend chal raha hai, naya Version 2026-12-26.31 nahi hai.
echo Pehle saari purani Twiggy wali kaali window band karo.
echo Phir git pull origin main karke START-Twiggy.bat ek baar phir chalao.
echo Browser me http://127.0.0.1:5173 kholo, localhost par atke to yahi address use karo.
pause
exit /b 1
:wrongfolder
echo.
echo Galti: Ye START file sahi Twiggy-Genie folder me nahi hai.
echo Sahi folder ke andar wali START-Twiggy.bat chalao, jahan backend aur frontend folder dikhte hon.
pause
exit /b 1
:nonode
echo.
echo Galti: Node.js ya npm nahi mila.
echo Pehle Node.js install karo: https://nodejs.org
echo Install ke baad START-Twiggy.bat phir chalao.
pause
exit /b 1
:oldnode
echo.
echo Galti: Node.js purana hai. Node 18 ya usse naya chahiye.
echo Naya Node.js install karo: https://nodejs.org
pause
exit /b 1
:installfail
echo.
echo Galti: npm install fail ho gaya.
echo Internet check karo, phir START-Twiggy.bat phir chalao.
echo Upar jo laal error likha hai uska screenshot bhejo.
pause
exit /b 1
:backendportbusy
echo.
echo Galti: Port 3000 par pehle se kuch aur ya purana backend chal raha hai.
echo Pehle saari purani Twiggy wali kaali window band karo.
echo Phir START-Twiggy.bat ek baar phir chalao.
pause
exit /b 1
:frontendportbusy
echo.
echo Galti: Port 5173 par pehle se kuch aur ya purana frontend chal raha hai.
echo Pehle saari purani Twiggy wali kaali window band karo.
echo Phir START-Twiggy.bat ek baar phir chalao.
pause
exit /b 1
:backendfailed
echo.
echo Galti: Backend 45 second me ready nahi hua.
echo Backend wali kaali window band mat karo. Usme jo error likha hai uska screenshot bhejo.
pause
exit /b 1
:frontendfailed
echo.
echo Galti: Frontend 45 second me ready nahi hua.
echo Frontend wali kaali window band mat karo. Usme jo error likha hai uska screenshot bhejo.
pause
exit /b 1
:checkbackenddeps
node -e "require('./backend/node_modules/express');require('./backend/node_modules/mongodb')" >nul 2>&1
exit /b %errorlevel%
:checkfrontenddeps
if not exist "frontend\node_modules\vite\bin\vite.js" exit /b 1
node "frontend\node_modules\vite\bin\vite.js" --version >nul 2>&1
exit /b %errorlevel%
:backendhealth
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r=Invoke-RestMethod -TimeoutSec 2 http://127.0.0.1:3000/api/health; if ($r.ok -eq $true -and $r.service -eq 'twiggy-genie' -and $r.version -eq '2026-12-26.31') { exit 0 } elseif ($r.service -eq 'twiggy-genie') { exit 2 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
exit /b %errorlevel%
:frontendhealth
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:5173/; if ($r.StatusCode -eq 200 -and $r.Content -match '2026-12-26.31') { exit 0 } elseif ($r.Content -match 'Twiggy Genie') { exit 2 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
exit /b %errorlevel%
:portbusy
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c=New-Object Net.Sockets.TcpClient; try { $a=$c.BeginConnect('127.0.0.1',%~1,$null,$null); if ($a.AsyncWaitHandle.WaitOne(700) -and $c.Connected) { exit 0 } else { exit 1 } } catch { exit 1 } finally { $c.Close() }" >nul 2>&1
exit /b %errorlevel%
