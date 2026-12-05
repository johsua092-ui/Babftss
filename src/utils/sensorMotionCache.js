// Cache posisi Sensor per objek mesh agar WeakMap tidak menerima UUID string.
export function updateSensorMotionCache(cache, block) {
  const previous = cache.get(block);
  const y = block.position.y;
  const falling = previous !== undefined && (previous.y - y) > 0.0008;
  const moving = !!(previous && block.userData.isSensor &&
    ((block.position.x - previous.x) ** 2 + (block.position.y - previous.y) ** 2 +
      (block.position.z - previous.z) ** 2) > 0.000001);
  cache.set(block, {
    y,
    x: block.position.x,
    z: block.position.z,
  });
  // `first` = block baru pertama kali disampel. Dipakai deteksi Sensor: pada
  // sampel pertama `falling` SELALU false (tidak ada pembanding), jadi block
  // yang sudah berada di volume pada sampel pertama TIDAK boleh langsung
  // dianggap "sudah di dalam sejak awal" — kalau tidak, latch mustahil
  // terjadi saat FPS rendah (block melompat jauh ke perut dalam 1 frame).
  return { falling, moving, first: previous === undefined };
}
