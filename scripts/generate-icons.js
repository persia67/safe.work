import fs from 'fs';
import path from 'path';
import { Jimp } from 'jimp';
import pngToIco from 'png-to-ico';

const SOURCE_IMAGE = path.join(process.cwd(), 'src/assets/images/danial_steel_hse_icon_1784310847898.jpg');
const PUBLIC_DIR = path.join(process.cwd(), 'public');
const DIST_DIR = path.join(process.cwd(), 'dist');
const BUILD_DIR = path.join(process.cwd(), 'build');
const ANDROID_RES_DIR = path.join(process.cwd(), 'android/app/src/main/res');
const WINDOWS_RES_DIR = path.join(process.cwd(), 'windows/runner/resources');
const ASSETS_ICON_DIR = path.join(process.cwd(), 'assets/icon');

async function main() {
  console.log(`Starting asset generation from source: ${SOURCE_IMAGE}`);

  if (!fs.existsSync(SOURCE_IMAGE)) {
    console.error(`Error: Source image not found at ${SOURCE_IMAGE}`);
    process.exit(1);
  }

  // Ensure public and temporary folders exist
  const tempDir = path.join(process.cwd(), 'temp_icons');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  try {
    // 1. Read source image
    console.log('Reading source image with Jimp...');
    const sourceImg = await Jimp.read(SOURCE_IMAGE);
    console.log(`Loaded image successfully. Size: ${sourceImg.width}x${sourceImg.height}`);

    // Create the sizes we need
    const sizes = [512, 256, 192, 144, 96, 72, 48, 32, 16];
    const imageCache = {};

    console.log('Resizing images...');
    for (const size of sizes) {
      const resized = sourceImg.clone();
      resized.resize({ w: size, h: size });
      const outPath = path.join(tempDir, `icon_${size}.png`);
      await resized.write(outPath);
      imageCache[size] = outPath;
      console.log(`- Created ${size}x${size} png at ${outPath}`);
    }

    // 2. Generate PWA/Web public/icon.png (512x512)
    console.log('Saving PWA public icons...');
    fs.copyFileSync(imageCache[512], path.join(PUBLIC_DIR, 'icon.png'));
    console.log(`- Copied 512x512 icon to ${path.join(PUBLIC_DIR, 'icon.png')}`);

    // Copy to dist/icon.png if dist folder exists
    if (fs.existsSync(DIST_DIR)) {
      fs.copyFileSync(imageCache[512], path.join(DIST_DIR, 'icon.png'));
      console.log(`- Copied 512x512 icon to ${path.join(DIST_DIR, 'icon.png')}`);
    }

    // Copy to build/ directory (electron-builder default buildResources)
    if (!fs.existsSync(BUILD_DIR)) {
      fs.mkdirSync(BUILD_DIR, { recursive: true });
    }
    fs.copyFileSync(imageCache[512], path.join(BUILD_DIR, 'icon.png'));
    console.log(`- Copied 512x512 icon to ${path.join(BUILD_DIR, 'icon.png')}`);

    // Copy to assets/icon/app_icon.png if folder exists
    if (fs.existsSync(ASSETS_ICON_DIR)) {
      fs.copyFileSync(imageCache[512], path.join(ASSETS_ICON_DIR, 'app_icon.png'));
      console.log(`- Copied 512x512 icon to ${path.join(ASSETS_ICON_DIR, 'app_icon.png')}`);
    }

    // 3. Generate Windows installer and favicons using png-to-ico
    console.log('Compiling Windows multi-resolution .ico files...');
    // We pass only standard Windows .ico resolutions: 256, 48, 32, 16
    const icoPngs = [
      imageCache[256],
      imageCache[48],
      imageCache[32],
      imageCache[16]
    ];

    const icoBuffer = await pngToIco(icoPngs);
    
    const publicIcoPath = path.join(PUBLIC_DIR, 'icon.ico');
    const publicFaviconPath = path.join(PUBLIC_DIR, 'favicon.ico');
    fs.writeFileSync(publicIcoPath, icoBuffer);
    fs.writeFileSync(publicFaviconPath, icoBuffer);
    console.log(`- Created public/icon.ico and public/favicon.ico`);

    // Write to build/ directory
    fs.writeFileSync(path.join(BUILD_DIR, 'icon.ico'), icoBuffer);
    fs.writeFileSync(path.join(BUILD_DIR, 'favicon.ico'), icoBuffer);
    console.log(`- Created build/icon.ico and build/favicon.ico`);

    if (fs.existsSync(DIST_DIR)) {
      fs.writeFileSync(path.join(DIST_DIR, 'icon.ico'), icoBuffer);
      fs.writeFileSync(path.join(DIST_DIR, 'favicon.ico'), icoBuffer);
      console.log(`- Copied .ico files to dist/`);
    }

    if (fs.existsSync(WINDOWS_RES_DIR)) {
      fs.writeFileSync(path.join(WINDOWS_RES_DIR, 'app_icon.ico'), icoBuffer);
      console.log(`- Copied .ico file to ${path.join(WINDOWS_RES_DIR, 'app_icon.ico')}`);
    }

    // 4. Update Android Resource Launchers
    if (fs.existsSync(ANDROID_RES_DIR)) {
      console.log('Updating Android launcher resource icons...');
      const androidMappings = [
        { folder: 'mipmap-mdpi', size: 48 },
        { folder: 'mipmap-hdpi', size: 72 },
        { folder: 'mipmap-xhdpi', size: 96 },
        { folder: 'mipmap-xxhdpi', size: 144 },
        { folder: 'mipmap-xxxhdpi', size: 192 }
      ];

      for (const mapping of androidMappings) {
        const mipmapFolderPath = path.join(ANDROID_RES_DIR, mapping.folder);
        if (fs.existsSync(mipmapFolderPath)) {
          // Standard launcher icon
          const launcherPath = path.join(mipmapFolderPath, 'ic_launcher.png');
          fs.copyFileSync(imageCache[mapping.size], launcherPath);

          // Round launcher icon
          const roundPath = path.join(mipmapFolderPath, 'ic_launcher_round.png');
          fs.copyFileSync(imageCache[mapping.size], roundPath);

          // Foreground launcher icon
          const foregroundPath = path.join(mipmapFolderPath, 'ic_launcher_foreground.png');
          fs.copyFileSync(imageCache[mapping.size], foregroundPath);

          console.log(`- Updated ${mapping.folder} icons (${mapping.size}x${mapping.size})`);
        }
      }
    } else {
      console.log('Android resource directory not found. Skipping android asset generation.');
    }

    // Clean up temp directory
    console.log('Cleaning up temporary icons...');
    fs.rmSync(tempDir, { recursive: true, force: true });
    console.log('Asset generation complete successfully!');

  } catch (err) {
    console.error('An error occurred during asset generation:', err);
    process.exit(1);
  }
}

main();
