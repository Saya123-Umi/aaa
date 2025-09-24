/**
 * 随机设备信息生成器
 * 用于生成随机的User-Agent、操作系统信息、客户端版本等
 */

// User-Agent 模板
const userAgents = [
  'connect-es/1.6.1',
  'connect-es/1.6.0',
  'connect-es/1.5.1',
  'connect-es/1.5.0',
  'connect-es/1.4.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'
];

// Cursor 客户端版本
const cursorVersions = [
  '1.5.5',
  '1.5.4',
  '1.5.3',
  '1.5.2',
  '1.5.1',
  '1.5.0',
  '1.4.9',
  '1.4.8',
  '1.4.7',
  '0.49.6',
  '0.49.5',
  '0.49.4',
  '0.48.7',
  '0.48.6',
  '0.48.5',
  '0.47.3',
  '0.47.2',
  '0.47.1',
  '0.45.11',
  '0.45.10'
];

// Windows 版本信息
const windowsVersions = [
  { os: 'win32', arch: 'x64', version: '10.0.22631', shell: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe' },
  { os: 'win32', arch: 'x64', version: '10.0.22621', shell: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe' },
  { os: 'win32', arch: 'x64', version: '10.0.19045', shell: 'C:\\Windows\\System32\\cmd.exe' },
  { os: 'win32', arch: 'x64', version: '10.0.19044', shell: 'C:\\Program Files\\Git\\bin\\bash.exe' },
  { os: 'win32', arch: 'x64', version: '10.0.19043', shell: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe' },
  { os: 'win32', arch: 'ia32', version: '10.0.17763', shell: 'C:\\Windows\\System32\\cmd.exe' },
  { os: 'win32', arch: 'x64', version: '10.0.26100', shell: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe' }  // Windows 11
];

// macOS 版本信息
const macVersions = [
  { os: 'darwin', arch: 'x64', version: '23.1.0', shell: '/bin/zsh' },        // macOS 14 Sonoma
  { os: 'darwin', arch: 'x64', version: '22.6.0', shell: '/bin/bash' },       // macOS 13 Ventura
  { os: 'darwin', arch: 'x64', version: '21.6.0', shell: '/bin/zsh' },        // macOS 12 Monterey
  { os: 'darwin', arch: 'arm64', version: '23.1.0', shell: '/bin/zsh' },      // M1/M2 Mac
  { os: 'darwin', arch: 'arm64', version: '22.6.0', shell: '/opt/homebrew/bin/fish' },  // M1/M2 with fish shell
  { os: 'darwin', arch: 'x64', version: '20.6.0', shell: '/bin/bash' },       // macOS 11 Big Sur
  { os: 'darwin', arch: 'x64', version: '19.6.0', shell: '/bin/zsh' }         // macOS 10.15 Catalina
];

// Linux 版本信息
const linuxVersions = [
  { os: 'linux', arch: 'x64', version: '5.15.0-91-generic', shell: '/bin/bash' },
  { os: 'linux', arch: 'x64', version: '5.15.0-88-generic', shell: '/usr/bin/zsh' },
  { os: 'linux', arch: 'x64', version: '6.2.0-39-generic', shell: '/bin/bash' },
  { os: 'linux', arch: 'x64', version: '5.19.0-50-generic', shell: '/usr/bin/fish' },
  { os: 'linux', arch: 'arm64', version: '5.15.0-91-generic', shell: '/bin/bash' },
  { os: 'linux', arch: 'x64', version: '6.5.0-14-generic', shell: '/bin/bash' },
  { os: 'linux', arch: 'x64', version: '5.4.0-169-generic', shell: '/bin/sh' }
];

// 时区列表
const timezones = [
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'America/New_York',
  'America/Los_Angeles',
  'America/Chicago',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Moscow',
  'Australia/Sydney',
  'America/Toronto',
  'Asia/Kolkata'
];

// 合并所有操作系统版本
const allOSVersions = [...windowsVersions, ...macVersions, ...linuxVersions];

/**
 * 从数组中随机选择一个元素
 */
function randomChoice(array) {
  return array[Math.floor(Math.random() * array.length)];
}

/**
 * 生成随机的设备信息
 * @param {boolean} preferWindows - 是否优先选择Windows系统（可选）
 * @returns {Object} 包含随机设备信息的对象
 */
function generateRandomDevice(preferWindows = false) {
  let osInfo;
  
  if (preferWindows) {
    // 70% 概率选择 Windows，30% 选择其他系统
    osInfo = Math.random() < 0.7 
      ? randomChoice(windowsVersions)
      : randomChoice(allOSVersions);
  } else {
    // 完全随机选择
    osInfo = randomChoice(allOSVersions);
  }

  return {
    userAgent: randomChoice(userAgents),
    cursorVersion: randomChoice(cursorVersions),
    timezone: randomChoice(timezones),
    metadata: {
      os: osInfo.os,
      arch: osInfo.arch,
      version: osInfo.version,
      path: osInfo.shell,
      timestamp: new Date().toISOString()
    }
  };
}

/**
 * 生成连贯的设备信息（同一会话使用相同的设备信息）
 * 使用 authToken 作为种子，确保同一个 token 生成相同的设备信息
 */
function generateConsistentDevice(authToken) {
  // 使用 token 的哈希值作为种子来选择设备信息
  const hash = authToken.split('').reduce((acc, char) => {
    return ((acc << 5) - acc) + char.charCodeAt(0);
  }, 0);
  
  const index = Math.abs(hash);
  
  const osInfo = allOSVersions[index % allOSVersions.length];
  const userAgent = userAgents[index % userAgents.length];
  const cursorVersion = cursorVersions[index % cursorVersions.length];
  const timezone = timezones[index % timezones.length];
  
  return {
    userAgent,
    cursorVersion,
    timezone,
    metadata: {
      os: osInfo.os,
      arch: osInfo.arch,
      version: osInfo.version,
      path: osInfo.shell,
      timestamp: new Date().toISOString()
    }
  };
}

/**
 * 生成适合特定操作系统的设备信息
 * @param {string} osType - 'windows', 'mac', 或 'linux'
 */
function generateDeviceForOS(osType) {
  let osVersions;
  
  switch(osType.toLowerCase()) {
    case 'windows':
    case 'win':
      osVersions = windowsVersions;
      break;
    case 'mac':
    case 'macos':
    case 'darwin':
      osVersions = macVersions;
      break;
    case 'linux':
      osVersions = linuxVersions;
      break;
    default:
      osVersions = allOSVersions;
  }
  
  const osInfo = randomChoice(osVersions);
  
  return {
    userAgent: randomChoice(userAgents),
    cursorVersion: randomChoice(cursorVersions),
    timezone: randomChoice(timezones),
    metadata: {
      os: osInfo.os,
      arch: osInfo.arch,
      version: osInfo.version,
      path: osInfo.shell,
      timestamp: new Date().toISOString()
    }
  };
}

module.exports = {
  generateRandomDevice,
  generateConsistentDevice,
  generateDeviceForOS,
  // 导出配置数组，便于自定义
  userAgents,
  cursorVersions,
  timezones,
  windowsVersions,
  macVersions,
  linuxVersions
};
