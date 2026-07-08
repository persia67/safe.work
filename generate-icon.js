import { Jimp } from 'jimp';
import fs from 'fs';
import pngToIco from 'png-to-ico';

async function generate() {
  const width = 256;
  const height = 256;
  
  // Create an image using Jimp
  const image = new Jimp({ width, height, color: 0x0f172aff });
  
  const centerX = 128;
  const centerY = 128;
  const outerRadius = 115;
  const innerRadius = 105;
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - centerX;
      const dy = y - centerY;
      const distSq = dx * dx + dy * dy;
      
      // Outer blue border (ring)
      if (distSq <= outerRadius * outerRadius && distSq >= (innerRadius + 2) * (innerRadius + 2)) {
        image.setPixelColor(0x3b82f6ff, x, y); // Blue ring #3b82f6
      }
      // Green circle
      else if (distSq < (innerRadius + 2) * (innerRadius + 2)) {
        // Check if inside the cross
        // Vertical bar
        const isVertical = Math.abs(dx) <= 18 && Math.abs(dy) <= 65;
        // Horizontal bar
        const isHorizontal = Math.abs(dy) <= 18 && Math.abs(dx) <= 65;
        
        if (isVertical || isHorizontal) {
          image.setPixelColor(0xffffffff, x, y); // White cross #ffffff
        } else {
          image.setPixelColor(0x10b981ff, x, y); // Emerald green #10b981
        }
      }
    }
  }
  
  // Save as temporary PNG
  await image.write('temp-icon.png');
  console.log('PNG icon generated successfully');
  
  // Convert PNG to ICO
  const buf = await pngToIco('temp-icon.png');
  fs.writeFileSync('public/favicon.ico', buf);
  console.log('ICO favicon generated successfully');
  
  // Clean up temp PNG
  try {
    fs.unlinkSync('temp-icon.png');
  } catch (e) {}
}

generate().catch(console.error);
