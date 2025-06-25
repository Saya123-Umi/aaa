const sharp = require('sharp');
const fs = require('fs').promises;
const path = require('path');

// 输入文件路径保持不变
const inputFile = "C:\\Users\\22858\\Pictures\\深空之眼\\f9887b0a-b4eb-49f6-bcbb-5874b5a59b86.jpg";
// 输出文件路径改为相对于当前脚本目录 (cursorAPI)，并更改后缀为 .avif
const outputFile = path.resolve(__dirname, 'compressed_output.avif');

async function compressImage() {
  try {
    // 检查输入文件是否存在
    try {
      await fs.access(inputFile);
    } catch (accessError) {
      console.error(`错误：无法访问输入文件: ${inputFile}`);
      console.error(accessError.message);
      return; // 文件不存在或无法访问，则退出
    }

    // 获取原始文件大小
    const originalStats = await fs.stat(inputFile);
    const originalSize = originalStats.size;
    console.log(`原始文件大小: ${originalSize} bytes (${(originalSize / (1024*1024)).toFixed(2)} MB)`);

    // 处理图片 - 只压缩，不调整尺寸
    await sharp(inputFile)
      // .resize({ width: 1568, height: 1568, fit: 'inside', withoutEnlargement: true }) // 移除 resize
      .avif({ quality: 50 }) // 将 AVIF 质量降低到 50
      .toFile(outputFile);

    // 获取压缩后文件大小
    const compressedStats = await fs.stat(outputFile);
    const compressedSize = compressedStats.size;
    console.log(`压缩后文件大小: ${compressedSize} bytes (${(compressedSize / (1024*1024)).toFixed(2)} MB)`);
    console.log(`压缩后的文件已保存到: ${outputFile}`);

  } catch (error) {
    console.error("处理图片时出错:", error);
  }
}

compressImage();