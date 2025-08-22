const fs = require('fs');
const path = require('path');
const pixelmatch = require('pixelmatch');
const { PNG } = require('pngjs');
const sharp = require('sharp');
const Jimp = require('jimp');

class ImageProcessor {
  static async loadAndNormalizeImage(imagePath) {
    const ext = path.extname(imagePath).toLowerCase();
    
    if (ext === '.png') {
      return this.loadPNG(imagePath);
    } else {
      return this.convertToPNG(imagePath);
    }
  }
  
  static async loadPNG(imagePath) {
    return new Promise((resolve, reject) => {
      fs.createReadStream(imagePath)
        .pipe(new PNG())
        .on('parsed', function() {
          resolve(this);
        })
        .on('error', reject);
    });
  }
  
  static async convertToPNG(imagePath) {
    try {
      // Use Sharp for high-quality conversion
      const { data, info } = await sharp(imagePath)
        .png()
        .raw()
        .ensureAlpha()
        .toBuffer({ resolveWithObject: true });
      
      // Create PNG-like object
      const png = new PNG({
        width: info.width,
        height: info.height
      });
      
      // Copy RGBA data
      png.data = Buffer.from(data);
      
      return png;
    } catch (error) {
      // Fallback to Jimp for broader format support
      const image = await Jimp.read(imagePath);
      const png = new PNG({
        width: image.bitmap.width,
        height: image.bitmap.height
      });
      
      // Convert JIMP data to PNG format
      for (let i = 0; i < image.bitmap.data.length; i += 4) {
        png.data[i] = image.bitmap.data[i];     // R
        png.data[i + 1] = image.bitmap.data[i + 1]; // G
        png.data[i + 2] = image.bitmap.data[i + 2]; // B
        png.data[i + 3] = image.bitmap.data[i + 3]; // A
      }
      
      return png;
    }
  }
  
  static async resizeToMatch(img1, img2) {
    const width = Math.max(img1.width, img2.width);
    const height = Math.max(img1.height, img2.height);
    
    if (img1.width !== width || img1.height !== height) {
      img1 = await this.resizeImage(img1, width, height);
    }
    
    if (img2.width !== width || img2.height !== height) {
      img2 = await this.resizeImage(img2, width, height);
    }
    
    return { img1, img2, width, height };
  }
  
  static async resizeImage(img, newWidth, newHeight) {
    const resized = new PNG({ width: newWidth, height: newHeight });
    
    // Fill with transparent pixels
    resized.data.fill(0);
    
    // Copy original image data
    for (let y = 0; y < Math.min(img.height, newHeight); y++) {
      for (let x = 0; x < Math.min(img.width, newWidth); x++) {
        const srcIdx = (img.width * y + x) << 2;
        const dstIdx = (newWidth * y + x) << 2;
        
        resized.data[dstIdx] = img.data[srcIdx];
        resized.data[dstIdx + 1] = img.data[srcIdx + 1];
        resized.data[dstIdx + 2] = img.data[srcIdx + 2];
        resized.data[dstIdx + 3] = img.data[srcIdx + 3];
      }
    }
    
    return resized;
  }
  
  static createDiffImage(width, height) {
    return new PNG({ width, height });
  }
  
  static pngToDataURL(png) {
    return new Promise((resolve, reject) => {
      const buffers = [];
      
      png.pack()
        .on('data', (chunk) => buffers.push(chunk))
        .on('end', () => {
          const buffer = Buffer.concat(buffers);
          const dataURL = `data:image/png;base64,${buffer.toString('base64')}`;
          resolve(dataURL);
        })
        .on('error', reject);
    });
  }
}

async function compareImages(imagePath1, imagePath2, options = {}) {
  const {
    threshold = 0.1,
    alpha = 0.1,
    antialiasing = true,
    includeAA = false
  } = options;
  
  try {
    // Load and normalize images
    const [img1, img2] = await Promise.all([
      ImageProcessor.loadAndNormalizeImage(imagePath1),
      ImageProcessor.loadAndNormalizeImage(imagePath2)
    ]);
    
    // Resize to match dimensions
    const { img1: resizedImg1, img2: resizedImg2, width, height } = 
      await ImageProcessor.resizeToMatch(img1, img2);
    
    // Create diff image
    const diff = ImageProcessor.createDiffImage(width, height);
    
    // Perform pixel comparison
    const pixelMatchOptions = {
      threshold,
      alpha,
      antialiasing,
      includeAA
    };
    
    const numDiffPixels = pixelmatch(
      resizedImg1.data,
      resizedImg2.data,
      diff.data,
      width,
      height,
      pixelMatchOptions
    );
    
    const totalPixels = width * height;
    const diffPercentage = ((numDiffPixels / totalPixels) * 100).toFixed(2);
    
    // Convert images to data URLs for display
    const [img1DataURL, img2DataURL, diffDataURL] = await Promise.all([
      ImageProcessor.pngToDataURL(resizedImg1),
      ImageProcessor.pngToDataURL(resizedImg2),
      ImageProcessor.pngToDataURL(diff)
    ]);
    
    return {
      image1: {
        path: imagePath1,
        dataURL: img1DataURL,
        width: resizedImg1.width,
        height: resizedImg1.height
      },
      image2: {
        path: imagePath2,
        dataURL: img2DataURL,
        width: resizedImg2.width,
        height: resizedImg2.height
      },
      diff: {
        dataURL: diffDataURL,
        width,
        height
      },
      stats: {
        totalPixels,
        diffPixels: numDiffPixels,
        diffPercentage: parseFloat(diffPercentage),
        similarity: parseFloat((100 - diffPercentage).toFixed(2)),
        dimensions: { width, height },
        options: pixelMatchOptions,
        timestamp: new Date().toISOString()
      }
    };
    
  } catch (error) {
    throw new Error(`Image comparison failed: ${error.message}`);
  }
}

module.exports = {
  compareImages,
  ImageProcessor
};