/**
 * 测试随机设备信息生成器
 */

const { 
  generateRandomDevice, 
  generateConsistentDevice, 
  generateDeviceForOS 
} = require('./src/utils/deviceGenerator');

console.log('========== 测试随机设备信息生成器 ==========\n');

// 1. 测试完全随机的设备信息
console.log('1. 完全随机的设备信息（生成5个）:');
console.log('----------------------------------------');
for (let i = 1; i <= 5; i++) {
  const device = generateRandomDevice();
  console.log(`\n设备 ${i}:`);
  console.log(`  User-Agent: ${device.userAgent}`);
  console.log(`  Cursor版本: ${device.cursorVersion}`);
  console.log(`  时区: ${device.timezone}`);
  console.log(`  操作系统: ${device.metadata.os}`);
  console.log(`  架构: ${device.metadata.arch}`);
  console.log(`  版本: ${device.metadata.version}`);
  console.log(`  Shell: ${device.metadata.path}`);
}

// 2. 测试一致性设备信息（相同token应该生成相同的设备）
console.log('\n\n2. 一致性设备信息（相同token生成相同设备）:');
console.log('----------------------------------------');
const testToken = 'test_token_12345';
const device1 = generateConsistentDevice(testToken);
const device2 = generateConsistentDevice(testToken);

console.log('\n第一次生成:');
console.log(`  User-Agent: ${device1.userAgent}`);
console.log(`  Cursor版本: ${device1.cursorVersion}`);
console.log(`  操作系统: ${device1.metadata.os}`);

console.log('\n第二次生成（应该相同）:');
console.log(`  User-Agent: ${device2.userAgent}`);
console.log(`  Cursor版本: ${device2.cursorVersion}`);
console.log(`  操作系统: ${device2.metadata.os}`);

console.log('\n验证一致性:', 
  device1.userAgent === device2.userAgent && 
  device1.cursorVersion === device2.cursorVersion && 
  device1.metadata.os === device2.metadata.os 
  ? '✅ 通过' : '❌ 失败'
);

// 3. 测试指定操作系统的设备信息
console.log('\n\n3. 指定操作系统的设备信息:');
console.log('----------------------------------------');

const windowsDevice = generateDeviceForOS('windows');
console.log('\nWindows设备:');
console.log(`  操作系统: ${windowsDevice.metadata.os}`);
console.log(`  版本: ${windowsDevice.metadata.version}`);
console.log(`  Shell: ${windowsDevice.metadata.path}`);

const macDevice = generateDeviceForOS('mac');
console.log('\nmacOS设备:');
console.log(`  操作系统: ${macDevice.metadata.os}`);
console.log(`  版本: ${macDevice.metadata.version}`);
console.log(`  Shell: ${macDevice.metadata.path}`);

const linuxDevice = generateDeviceForOS('linux');
console.log('\nLinux设备:');
console.log(`  操作系统: ${linuxDevice.metadata.os}`);
console.log(`  版本: ${linuxDevice.metadata.version}`);
console.log(`  Shell: ${linuxDevice.metadata.path}`);

// 4. 测试Windows优先模式
console.log('\n\n4. Windows优先模式（70%概率选择Windows）:');
console.log('----------------------------------------');
const devices = [];
for (let i = 0; i < 100; i++) {
  devices.push(generateRandomDevice(true)); // preferWindows = true
}

const windowsCount = devices.filter(d => d.metadata.os === 'win32').length;
const macCount = devices.filter(d => d.metadata.os === 'darwin').length;
const linuxCount = devices.filter(d => d.metadata.os === 'linux').length;

console.log(`\n100次生成的统计结果:`);
console.log(`  Windows: ${windowsCount}% (预期约70%)`);
console.log(`  macOS: ${macCount}%`);
console.log(`  Linux: ${linuxCount}%`);

console.log('\n\n========== 测试完成 ==========');
