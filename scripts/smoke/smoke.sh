#!/usr/bin/env bash
# Smoke test on an emulator: the title with the stall in 3D, a whole first day served by the orders (one served
# wrong), the results, the town with its inked map, the regulars and upgrades.
PKG=com.anuragstpl.chaistall
source "$(dirname "$0")/${SMOKE_HEAD:-head.sh}"
shot 01-title
connect
js "JSON.stringify({banner: getComputedStyle(document.documentElement).getPropertyValue('--banner'), top: getComputedStyle(document.documentElement).getPropertyValue('--top'), text: __g.text().slice(0,80), gl: !!document.createElement('canvas').getContext('webgl2')})"
js "(async()=>{ __g.auto([2], 1, 300).then(r=>window.__r=r); for (let k=0;k<120 && !window.__r;k++) await new Promise(r=>setTimeout(r,1000)); return String(window.__r||'playing') })()"
shot 02-order
js "(async()=>{ const r = await __g.auto([2], -1, 300); return r.slice(0,200) })()"
shot 03-results
js "(async()=>{ __g.go.town(); await new Promise(r=>setTimeout(r,9000)); return __g.text().slice(0,200) })()"
shot 04-town
js "(async()=>{ __g.go.regulars(); await new Promise(r=>setTimeout(r,1500)); return __g.text().slice(0,200) })()"
shot 05-regulars
js "(async()=>{ __g.go.upgrades(); await new Promise(r=>setTimeout(r,1500)); return __g.text().slice(0,200) })()"
shot 06-upgrades
js "(async()=>{ __g.go.title(); await new Promise(r=>setTimeout(r,5000)); return __g.text().slice(0,120) })()"
shot 07-title
finish
