'use strict';
const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '..');
const generatedPath = path.resolve(backendRoot, 'src/generated/prisma');
const prismaClientPath = path.resolve(backendRoot, 'node_modules/.prisma/client');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copy(src, dest) {
  ensureDir(path.dirname(dest));
  if (!fs.existsSync(dest)) {
    fs.copyFileSync(src, dest);
    return true;
  }
  return false;
}

function copyTree(srcDir, destDir, filter) {
  ensureDir(destDir);
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyTree(src, dest, filter);
    } else if (!filter || filter(entry.name)) {
      copy(src, dest);
    }
  }
}

// The generated client lives at src/generated/prisma. On Windows hosts,
// ensure node_modules/.prisma/client has the runtime and engine binary
// so the built backend can resolve the query engine from that location.
if (fs.existsSync(generatedPath)) {
  copyTree(path.join(generatedPath, 'runtime'), path.join(prismaClientPath, 'runtime'));
  const engineBinary = path.join(generatedPath, 'query_engine-windows.dll.node');
  if (fs.existsSync(engineBinary)) {
    const dest = path.join(prismaClientPath, 'query_engine-windows.dll.node');
    if (!fs.existsSync(dest)) {
      copy(engineBinary, dest);
    }
  }
  console.log('Prepared node_modules/.prisma/client from generated client.');
} else {
  console.warn('Generated client not found at', generatedPath);
}
