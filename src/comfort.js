// Motion-comfort levels. The roach steers itself, so the view must be smooth: no bob, no roll, slow turns.
//   eye    height of the eyes above the floor (film: .17); higher means the floor streams past more slowly
//   yaw, pitch  the fastest the view may turn, rad/s
//   dead   bends smaller than this (rad) do not turn the view at all; ahead = how far down the road it looks
//   tunnel how far the edges darken while turning, climbing or running; flow = how much the near floor softens
export const COMFORT = {
  max: { name: '強', note: '畫面最穩，轉彎時邊緣會明顯變暗', bob: 0, sway: 0, shake: 0, kick: 0, lean: 0, fov: 68, eye: .34, yaw: .65, dead: .4, ahead: 10, gain: 1.2, pitch: .5, climb: 1.2, drop: 1.25, ant: .12, wing: .3, tunnel: 1, flow: .85, still: true },
  mid: { name: '一般', note: '鏡頭不晃，轉彎時邊緣稍微變暗', bob: 0, sway: 0, shake: .10, kick: 0, lean: 0, fov: 72, eye: .31, yaw: .85, dead: .3, ahead: 9, gain: 1.4, pitch: .7, climb: 1, drop: 1, ant: .3, wing: .5, tunnel: .6, flow: .6, still: true },
  off: { name: '關', note: '最刺激，鏡頭會跟著腳步和拖鞋晃動', bob: 1, sway: 1, shake: 1, kick: .5, lean: 1, fov: 0, eye: .17, yaw: 1.8, dead: .06, ahead: 5, gain: 2.2, pitch: 1.4, climb: .85, drop: .75, ant: 1, wing: 1, tunnel: 0, flow: 0, still: false },
};
