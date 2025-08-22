# Image Diff App

A powerful desktop application for macOS that compares images pixel-by-pixel and generates detailed difference heatmaps. Built with Electron and Node.js.

## Features

### GUI Mode
- **Drag & Drop Interface**: Simply drag images into the comparison zones
- **Side-by-Side Comparison**: View original images and difference map simultaneously  
- **Real-time Statistics**: Get detailed metrics about pixel differences and similarity
- **Adjustable Threshold**: Fine-tune sensitivity with a real-time slider
- **Batch Processing**: Compare multiple image pairs at once
- **Export Results**: Save difference images and statistics as PNG/JSON files
- **Native macOS Integration**: Optimized for macOS with native file dialogs

### CLI Mode
- **Single Comparisons**: Compare two images from the command line
- **Batch Mode**: Process entire directories of images
- **Customizable Options**: Control threshold, output directory, and processing options
- **Detailed Reporting**: Generate comprehensive statistics and summaries
- **Verbose Output**: Track progress for large batch operations

### Supported Formats
- PNG (native support)
- JPEG/JPG (converted via Sharp)
- WebP (converted via Sharp)

## Installation

### Prerequisites
- macOS 10.14 or later
- Node.js 16+ 

### Setup
```bash
# Clone or download the project
cd image-diff-app

# Install dependencies
npm install

# For development
npm run dev

# For production
npm start
```

### Building for Distribution
```bash
# Build macOS .dmg package
npm run dist

# The .dmg file will be created in the dist/ directory
```

## Usage

### GUI Mode

1. **Launch the app**:
   ```bash
   npm start
   ```

2. **Load Images**:
   - Click "Select Images" to choose two images
   - Or drag & drop images into the designated zones
   - Or click individual drop zones to select images one at a time

3. **Adjust Settings**:
   - Use the threshold slider to control sensitivity (0.0 = strict, 1.0 = lenient)
   - Lower values detect smaller differences
   - Higher values ignore minor variations

4. **View Results**:
   - Difference map shows red pixels where images differ
   - Statistics panel shows detailed metrics
   - Export results using the "Export Results" button

5. **Batch Processing**:
   - Click "Batch Mode" for multiple comparisons
   - Select multiple images (pairs will be created automatically)
   - Monitor progress and view results summary

### CLI Mode

#### Single Comparison
```bash
# Basic comparison
npm run cli image1.png image2.png

# With custom threshold and output directory
npm run cli image1.png image2.png -t 0.05 -o ./my-results

# Disable antialiasing detection
npm run cli image1.png image2.png --no-antialiasing
```

#### Batch Mode
```bash
# Compare all images in a directory
npm run cli --batch ./my-images

# Verbose batch processing with custom settings
npm run cli --batch ./my-images -v -t 0.2 -o ./batch-results
```

#### CLI Options
```
-h, --help              Show help message
-t, --threshold <n>     Pixel difference threshold (0-1, default: 0.1)
-o, --output <dir>      Output directory (default: ./diff-output)
-v, --verbose           Verbose output
-b, --batch             Batch mode - compare all image pairs in directory
--no-antialiasing       Disable antialiasing detection
--include-aa            Include antialiasing in diff calculation
```

## Technical Details

### Architecture
- **Main Process**: Electron main process handles file operations and IPC
- **Renderer Process**: Frontend UI with secure context isolation
- **Image Processing**: Node.js backend using proven libraries

### Core Dependencies
- **pixelmatch**: Fast pixel-level image comparison
- **sharp**: High-performance image processing and conversion
- **pngjs**: Native PNG parsing and manipulation
- **jimp**: Fallback image processing for broader format support

### Security Features
- `contextIsolation: true` - Isolates the main world from the isolated world
- `nodeIntegration: false` - Prevents Node.js access from renderer
- Secure IPC communication via preload scripts
- No direct file system access from renderer

### Performance Optimizations
- Efficient pixel-by-pixel comparison algorithms
- Smart image resizing to handle mismatched dimensions
- Asynchronous processing to prevent UI blocking
- Memory-efficient handling of large images

## Output Files

### Single Comparison
- `image1_vs_image2_diff.png` - Difference heatmap
- `image1_vs_image2_stats.json` - Detailed statistics

### Batch Mode
- `imageA_vs_imageB_diff.png` - Individual diff images
- `imageA_vs_imageB_stats.json` - Individual statistics  
- `batch-summary.json` - Overall batch results

### Statistics Format
```json
{
  "totalPixels": 1920000,
  "diffPixels": 45230,
  "diffPercentage": 2.36,
  "similarity": 97.64,
  "dimensions": {
    "width": 1200,
    "height": 1600
  },
  "options": {
    "threshold": 0.1,
    "antialiasing": true
  },
  "timestamp": "2025-08-22T10:30:45.123Z"
}
```

## Development

### Project Structure
```
src/
├── main.js           # Electron main process
├── preload.js        # Secure IPC bridge
├── index.html        # GUI interface
├── renderer.js       # Frontend logic
├── image-processor.js # Core comparison engine
└── cli.js           # Command line interface

assets/
└── icon.icns        # macOS app icon

dist/                # Built packages
node_modules/        # Dependencies
package.json         # Project configuration
```

### Development Scripts
```bash
# Start in development mode (with DevTools)
npm run dev

# Start in production mode
npm start

# Run CLI directly
node src/cli.js <args>

# Build for distribution
npm run build
npm run dist
```

### Adding New Features

1. **New Image Formats**: Extend `ImageProcessor.convertToPNG()` method
2. **Comparison Algorithms**: Add options to the `compareImages()` function
3. **Export Formats**: Extend the export handlers in `main.js`
4. **UI Components**: Modify `index.html` and `renderer.js`

## Troubleshooting

### Common Issues

**Images not loading:**
- Verify file formats are supported (PNG, JPEG, WebP)
- Check file permissions
- Ensure files aren't corrupted

**Comparison failing:**
- Try reducing threshold value
- Check if images are too large (memory limitations)
- Verify both images loaded successfully

**CLI not working:**
- Ensure Node.js 16+ is installed
- Run `npm install` to install dependencies
- Check file paths are correct

**Performance issues:**
- Large images may take time to process
- Close other memory-intensive applications
- Consider using batch mode for multiple comparisons

### System Requirements
- **macOS**: 10.14 Mojave or later
- **RAM**: 4GB minimum, 8GB recommended for large images
- **Storage**: 100MB for app, additional space for output files
- **CPU**: Any modern processor (optimized for Apple Silicon)

## Advanced Usage

### Custom Thresholds
- **0.0**: Detect any pixel difference (very strict)
- **0.1**: Default setting, good balance
- **0.2**: Ignore minor variations (more lenient)
- **0.5+**: Only detect major differences

### Batch Processing Tips
- Organize images in folders by comparison groups
- Use verbose mode (`-v`) to monitor progress
- Set appropriate output directory to avoid clutter
- Review batch summary for overview of results

### Integration with Other Tools
The CLI can be integrated into automated workflows:

```bash
#!/bin/bash
# Example: Compare screenshots before/after changes
npm run cli before_screenshot.png after_screenshot.png -o ./test-results
if [ $? -eq 0 ]; then
    echo "Visual regression test passed"
else
    echo "Visual differences detected"
fi
```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b new-feature`
3. Make changes and test thoroughly
4. Commit changes: `git commit -am 'Add new feature'`
5. Push to branch: `git push origin new-feature`
6. Create Pull Request

### Code Style
- Use ES6+ features
- Follow existing naming conventions
- Add comments for complex logic
- Test on macOS before submitting

## License

MIT License - see LICENSE file for details.

## Acknowledgments

- [pixelmatch](https://github.com/mapbox/pixelmatch) - Fast pixel comparison
- [Sharp](https://sharp.pixelplumbing.com/) - High-performance image processing
- [Electron](https://electronjs.org/) - Cross-platform desktop apps