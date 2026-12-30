# Runs on the build machine's emulator: opens the app, shows two notifications, and saves pictures.
P=noor.light.app; shot() { adb exec-out screencap -p > out/$1.png; }
say() { adb shell "am broadcast -n $P/.Check --es kind $1 --es name $2 --es ref 5 --es tag $3"; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb logcat -c; adb shell am start -n $P/.MainActivity; sleep 60; shot open
adb shell am broadcast -n $P/.Check; sleep 15
adb shell input keyevent KEYCODE_HOME; sleep 3
say message Sara chat:5; sleep 2; say call Sara call:5; sleep 2; shot ringing
adb shell cmd statusbar expand-notifications; sleep 3; shot shade
adb shell dumpsys notification --noredact | grep -A12 "NotificationRecord.*$P" | head -60 > out/notices.txt
say hangup Sara call:5; sleep 2; shot afterhangup
adb logcat -d | grep -E "NoorCheck|AndroidRuntime|$P|Firebase" | tail -150 > out/log.txt
adb shell dumpsys package $P | grep -E "version|POST_NOTIF" > out/package.txt
true
