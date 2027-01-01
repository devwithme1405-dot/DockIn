#!/usr/bin/env bash
# The real MyCamu sync, and answering chats from a notification, on the JVM against pretend servers that fail in every way they can.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
fakes="$here/android-fakes"
# A fake stands in for the stub, or the app's own class, of the same name.
mine="$(cd "$fakes" && find . -name '*.java' | sort)"
rest="$( (cd "$here/android-stubs" && find . -name '*.java' | sort) | comm -23 - <(echo "$mine") | sed "s#^\.#$here/android-stubs#")"
app="$( (cd "$here/../android/app/src/main/java" && find . -name '*.java' | sort) | comm -23 - <(echo "$mine") | sed "s#^\.#$here/../android/app/src/main/java#")"
# shellcheck disable=SC2086
javac -nowarn -d "$out" $(echo "$mine" | sed "s#^\.#$fakes#") $rest $app 2>&1 | grep -v 'deprecated API\|Recompile with\|Picked up' || true
for t in NotesTest CamuTroubleTest; do java -cp "$out" com.dockin.student.$t 2>&1 | grep -v 'Picked up'; done
