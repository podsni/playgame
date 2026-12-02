import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OrbitCamera } from './camera';

test('orbit follows the tire, rotates past a half turn and returns to the chase camera', () => {
  const cam = new OrbitCamera();
  const flat = () => 0;
  cam.update({x: 0,y: 10,z: 0},1,0,true,flat);
  const original = { ...cam.eye };
  cam.drag(690,60,390);
  cam.update({x:0,y:10,z:0},1,0,true,flat);
  assert.ok(cam.yaw < -Math.PI * .75);
  assert.notEqual(Math.round(cam.eye.x),Math.round(original.x));
  cam.preset(false);
  cam.update({x:0,y:10,z:0},2,0,true,flat);
  assert.ok(Math.abs(cam.eye.x-original.x)<.001);
  cam.resetFollow();
  cam.update({x:48,y:10,z:80},1,0,true,flat);
  assert.ok(Math.abs(cam.eye.x-original.x-48)<.001);
});

test('zoom is bounded and the camera stays above uneven terrain', () => {
  const cam=new OrbitCamera();
  const center={ x:0,y:5,z:0 };
  cam.zoomBy(.001);
  cam.drag(0,-1000,320);
  cam.update(center,1,0,true,()=>12);
  assert.ok(cam.eye.y>=13.37);
  const nearest=Math.hypot(cam.eye.x,cam.eye.z);
  cam.zoomBy(1000);
  cam.update(center,1,0,true,()=>12);
  assert.ok(Math.hypot(cam.eye.x,cam.eye.z)>nearest*2);
  assert.ok(Math.hypot(cam.eye.x,cam.eye.z)<33);
});
