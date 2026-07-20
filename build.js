// build.js - Static assets compilation for Capacitor
const fs = require('fs');
const path = require('path');

const FILES_TO_COPY = ['index.html', 'index.css', 'app.js', 'mockData.js', 'logo.jpg'];
const targetDir = path.join(__dirname, 'www');

try {
  // Clean or create target directory
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  fs.mkdirSync(targetDir);

  // Copy each application asset
  FILES_TO_COPY.forEach(file => {
    const srcPath = path.join(__dirname, file);
    const destPath = path.join(targetDir, file);
    
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(`Copied: ${file} -> www/${file}`);
    } else {
      console.warn(`Warning: Source file ${file} not found.`);
    }
  });

  console.log('Build successful! Web assets compiled in www/ folder.');
} catch (err) {
  console.error('Build failed:', err);
  process.exit(1);
}
