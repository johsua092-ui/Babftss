import { updateSensorMotionCache } from './src/utils/sensorMotionCache.js';

let pass = 0;
let fail = 0;
function check(condition, message) {
  if (condition) {
    pass++;
    console.log(`PASS ${message}`);
  } else {
    fail++;
    console.error(`FAIL ${message}`);
  }
}

const cache = new WeakMap();
const block = {
  uuid: 'mesh-uuid',
  position: { x: 0, y: 2, z: 0 },
  userData: { isSensor: false, anchored: false },
};
let result;
try {
  result = updateSensorMotionCache(cache, block);
} catch (error) {
  console.error(`UNEXPECTED ERROR: ${error.stack || error}`);
  fail++;
}
check(result && result.falling === false, 'first sample is not a fall');
check(cache.get(block)?.y === 2, 'cache stores sample by mesh identity');
check(cache.get(block.uuid) === undefined, 'cache does not use UUID string keys');
block.position.y = 1.99;
result = updateSensorMotionCache(cache, block);
check(result.falling === true, 'downward unanchored sample is detected as falling');
block.userData.isSensor = true;
block.position.x = 0.01;
result = updateSensorMotionCache(cache, block);
check(result.moving === true, 'moving Sensor sample is detected');
console.log(`\n${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
