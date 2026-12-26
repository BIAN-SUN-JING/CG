// 黄道北极取 +Z，XY 为黄道面。时间单位为平太阳日。
const SolarSystem = (() => {
  const TAU = 2 * Math.PI;
  const rad = degrees => degrees * Math.PI / 180;
  // JPL Astrodynamic Parameters；NASA Lunar Thermal Analysis Guidebook 表 3。
  const year = 365.25636, siderealDay = 86164.09054 / 86400, month = 27.3217;
  const earthTilt = rad(23.4393), lunarInclination = rad(5.145), moonTilt = rad(-1.542);
  // 展示尺度。天体与轨道共用世界坐标，周期独立于显示距离。
  const earthOrbit = 11.8, moonOrbit = 3.1;
  const radius = { sun: 2.05, earth: 1.14, moon: 0.33 };
  const origin = [0, 0, 0];
  const add = (a, b) => a.map((x, i) => x + b[i]);
  const scale = (a, k) => a.map(x => x * k);
  const unit = a => scale(a, 1 / (Math.hypot(...a) || 1));
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];

  function frame(tilt, spin) {
    // 列向量组成 Rx(tilt) Rz(spin)，先绕天体本地北轴自转。
    const c = Math.cos(spin), s = Math.sin(spin), ct = Math.cos(tilt), st = Math.sin(tilt);
    return [c, s*ct, s*st, -s, c*ct, c*st, 0, -st, ct];
  }

  function circle(angle, distance, inclination) {
    const y = distance * Math.sin(angle);
    return [distance * Math.cos(angle), y * Math.cos(inclination), y * Math.sin(inclination)];
  }

  function pose(days) {
    const phase = (period, offset) => TAU * ((days % period) / period) + offset;
    const earth = circle(phase(year, 0.18), earthOrbit, 0);
    const lunarPhase = phase(month, 0.83);
    const moon = add(earth, circle(lunarPhase, moonOrbit, lunarInclination));
    // 月球本初子午线朝向地球一侧。两者共用恒星月相位，
    // 月轴与轨道法线相差约 6.687°，近侧朝向可有少量纬向摆动。
    return { earth, moon, earthFrame: frame(earthTilt, phase(siderealDay, 2.32)),
      moonFrame: frame(moonTilt, lunarPhase + Math.PI) };
  }
  return { pose, frame, circle, origin, radius, year, month, siderealDay, earthOrbit,
    moonOrbit, lunarInclination, TAU, add, scale, unit, dot, cross };
})();
