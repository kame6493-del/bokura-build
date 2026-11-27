#!/bin/bash
# android-emutest.yml の中で動く(エミュレーターが立ち上がった後)。APK を入れて起動し、[SIMSTAD] DONE か時間切れまで、記憶と落ちを集める。
set -u
MIN=${1:-45}
PKG=jp.bokuranoballpark.app
mkdir -p out
# 描く側を止める試しのために root の adb にする(adbd が後から立ち上げ直すので、落ち着くまで待つ)
adb root >/dev/null 2>&1 || true
sleep 12; adb wait-for-device; for i in $(seq 1 30); do adb shell true >/dev/null 2>&1 && break; sleep 2; done
adb shell getprop ro.build.version.release > out/android_version.txt
adb shell cat /proc/meminfo | head -5 > out/device_meminfo.txt
adb shell dumpsys package com.google.android.webview | grep -m2 versionName > out/webview_version.txt || true
adb install -r -g apk/*.apk 2>&1 | tail -2
adb logcat -c
( while true; do adb logcat -v time >> out/logcat.txt 2>/dev/null; sleep 2; adb wait-for-device; done ) &
LOGPID=$!
adb shell am start -n $PKG/.MainActivity
START=$(date +%s); i=0
echo "t,app_pss_kb,renderer_pid,renderer_pss_kb,gpu_pss_kb,avail_kb" > out/mem.csv
while true; do
  EL=$(( $(date +%s) - START ))
  [ $EL -gt $(( MIN * 60 )) ] && { echo "time limit"; break; }
  grep -q "\[SIMSTAD\] DONE" out/logcat.txt && { echo "done at ${EL}s"; break; }
  APP=$(adb shell dumpsys meminfo $PKG 2>/dev/null | awk '/TOTAL PSS:|TOTAL:/{print $3; exit}')
  RP=$(adb shell ps -A -o PID,NAME 2>/dev/null | awk '/sandboxed_process/{print $1; exit}')
  RPSS=""; [ -n "$RP" ] && RPSS=$(adb shell dumpsys meminfo $RP 2>/dev/null | awk '/TOTAL PSS:|TOTAL:/{print $3; exit}')
  GP=$(adb shell ps -A -o PID,NAME 2>/dev/null | awk '/privileged_process/{print $1; exit}')
  GPSS=""; [ -n "$GP" ] && GPSS=$(adb shell dumpsys meminfo $GP 2>/dev/null | awk '/TOTAL PSS:|TOTAL:/{print $3; exit}')
  AV=$(adb shell cat /proc/meminfo | awk '/MemAvailable/{print $2}')
  echo "$EL,$APP,$RP,$RPSS,$GPSS,$AV" >> out/mem.csv
  # 描く側が止められた時に、アプリごと落ちずに開き直すかの試し(KILL_AT の球場で遊び始めたら 1 回だけ描く側を kill -9)
  if [ -n "${KILL_AT:-}" ] && [ -z "${KILLED:-}" ] && grep -q "\[SIMSTAD\] PLAYING $KILL_AT" out/logcat.txt && [ -n "$RP" ]; then
    sleep 20; APID=$(adb shell pidof $PKG); echo "kill renderer $RP at ${EL}s (app pid $APID)" | tee out/kill.txt
    adb shell kill -9 $RP || adb shell su 0 kill -9 $RP || true
    KILLED=1; sleep 15; echo "app pid after: $(adb shell pidof $PKG)" | tee -a out/kill.txt
  fi
  if [ $(( i % 6 )) -eq 0 ]; then adb exec-out screencap -p > "out/shot_$(printf %04d $EL).png" 2>/dev/null || true; fi
  i=$(( i + 1 ))
  sleep 10
done
adb shell ps -A -o PID,RSS,NAME | grep -iE "bokura|webview|sandbox" > out/ps_end.txt || true
adb shell dumpsys meminfo $PKG > out/meminfo_app_end.txt 2>&1 || true
kill $LOGPID 2>/dev/null || true; pkill -f "adb logcat" || true
echo "=== SIMSTAD ==="; grep -h "SIMSTAD" out/logcat.txt | grep -vE "\] S \{" | tail -n 80
echo "=== crash / renderer gone / lmk ==="; grep -iE "Bokura|Renderer process (crashed|gone)|onRenderProcessGone|RenderProcessGone|lowmemorykiller|lmkd.*kill|Fatal signal|ANR in|FATAL EXCEPTION|am_kill|has died|SIMSTAD\] RELOAD" out/logcat.txt | head -n 60
echo "=== mem.csv peaks (MB) ==="; awk -F, 'NR>1{if($2>a)a=$2; if($4>r)r=$4; if($5>g)g=$5; if(m==""||$6<m)m=$6} END{printf "app %.0f renderer %.0f gpu %.0f minAvail %.0f\n", a/1024, r/1024, g/1024, m/1024}' out/mem.csv
exit 0
