#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');
const { compareImages } = require('./image-processor');

class ImageDiffCLI {
  constructor() {
    this.args = process.argv.slice(2);
    this.options = {
      threshold: 0.1,
      alpha: 0.1,
      antialiasing: true,
      includeAA: false,
      outputDir: './diff-output',
      verbose: false,
      batch: false
    };
  }

  async run() {
    try {
      await this.parseArguments();
      
      if (this.options.help) {
        this.showHelp();
        return;
      }

      if (this.options.batch) {
        await this.runBatchMode();
      } else {
        await this.runSingleComparison();
      }
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  }

  async parseArguments() {
    for (let i = 0; i < this.args.length; i++) {
      const arg = this.args[i];
      
      switch (arg) {
        case '-h':
        case '--help':
          this.options.help = true;
          break;
          
        case '-t':
        case '--threshold':
          this.options.threshold = parseFloat(this.args[++i]);
          if (isNaN(this.options.threshold) || this.options.threshold < 0 || this.options.threshold > 1) {
            throw new Error('Threshold must be a number between 0 and 1');
          }
          break;
          
        case '-o':
        case '--output':
          this.options.outputDir = this.args[++i];
          break;
          
        case '-v':
        case '--verbose':
          this.options.verbose = true;
          break;
          
        case '-b':
        case '--batch':
          this.options.batch = true;
          break;
          
        case '--no-antialiasing':
          this.options.antialiasing = false;
          break;
          
        case '--include-aa':
          this.options.includeAA = true;
          break;
          
        default:
          if (!arg.startsWith('-')) {
            if (!this.options.input1) {
              this.options.input1 = arg;
            } else if (!this.options.input2) {
              this.options.input2 = arg;
            } else if (this.options.batch) {
              this.options.batchInputs = this.options.batchInputs || [];
              this.options.batchInputs.push(arg);
            }
          } else {
            throw new Error(`Unknown option: ${arg}`);
          }
          break;
      }
    }

    if (!this.options.batch && (!this.options.input1 || !this.options.input2)) {
      throw new Error('Two input images are required for comparison');
    }

    if (this.options.batch && !this.options.input1) {
      throw new Error('At least one input directory is required for batch mode');
    }
  }

  showHelp() {
    console.log(`
Image Diff CLI - Compare images and generate difference maps

USAGE:
  Single comparison:
    node cli.js <image1> <image2> [options]
  
  Batch mode:
    node cli.js --batch <directory> [options]

OPTIONS:
  -h, --help              Show this help message
  -t, --threshold <n>     Pixel difference threshold (0-1, default: 0.1)
  -o, --output <dir>      Output directory (default: ./diff-output)
  -v, --verbose           Verbose output
  -b, --batch             Batch mode - compare all image pairs in directory
  --no-antialiasing       Disable antialiasing detection
  --include-aa            Include antialiasing in diff calculation

EXAMPLES:
  node cli.js image1.png image2.png
  node cli.js image1.png image2.png -t 0.05 -o ./results
  node cli.js --batch ./images -v
  node cli.js --batch ./images -t 0.2 --no-antialiasing
`);
  }

  async runSingleComparison() {
    const { input1, input2 } = this.options;
    
    this.log(`Comparing: ${input1} vs ${input2}`);
    
    // Ensure output directory exists
    await this.ensureOutputDir();
    
    const result = await compareImages(input1, input2, {
      threshold: this.options.threshold,
      alpha: this.options.alpha,
      antialiasing: this.options.antialiasing,
      includeAA: this.options.includeAA
    });
    
    // Generate output filenames
    const basename1 = path.basename(input1, path.extname(input1));
    const basename2 = path.basename(input2, path.extname(input2));
    const diffFilename = `${basename1}_vs_${basename2}_diff.png`;
    const statsFilename = `${basename1}_vs_${basename2}_stats.json`;
    
    // Save diff image
    await this.saveDiffImage(result.diff.dataURL, diffFilename);
    
    // Save stats
    await this.saveStats(result.stats, statsFilename);
    
    // Print results
    this.printComparisonResults(result.stats, diffFilename);
  }

  async runBatchMode() {
    const inputDir = this.options.input1;
    
    this.log(`Running batch comparison in: ${inputDir}`);
    
    // Get all image files
    const imageFiles = await this.getImageFiles(inputDir);
    
    if (imageFiles.length < 2) {
      throw new Error('Need at least 2 images for batch comparison');
    }
    
    this.log(`Found ${imageFiles.length} image files`);
    
    // Ensure output directory exists
    await this.ensureOutputDir();
    
    const results = [];
    let completed = 0;
    
    // Compare all pairs
    for (let i = 0; i < imageFiles.length - 1; i++) {
      for (let j = i + 1; j < imageFiles.length; j++) {
        const file1 = imageFiles[i];
        const file2 = imageFiles[j];
        
        try {
          const result = await compareImages(file1.path, file2.path, {
            threshold: this.options.threshold,
            alpha: this.options.alpha,
            antialiasing: this.options.antialiasing,
            includeAA: this.options.includeAA
          });
          
          // Generate output filenames
          const diffFilename = `${file1.name}_vs_${file2.name}_diff.png`;
          const statsFilename = `${file1.name}_vs_${file2.name}_stats.json`;
          
          // Save files
          await this.saveDiffImage(result.diff.dataURL, diffFilename);
          await this.saveStats(result.stats, statsFilename);
          
          results.push({
            file1: file1.name,
            file2: file2.name,
            stats: result.stats,
            diffFile: diffFilename,
            success: true
          });
          
          completed++;
          this.log(`Completed: ${file1.name} vs ${file2.name} (${completed} comparisons)`);
          
        } catch (error) {
          results.push({
            file1: file1.name,
            file2: file2.name,
            error: error.message,
            success: false
          });
          
          this.log(`Failed: ${file1.name} vs ${file2.name} - ${error.message}`);
        }
      }
    }
    
    // Save batch summary
    await this.saveBatchSummary(results);
    this.printBatchResults(results);
  }

  async getImageFiles(directory) {
    const files = await fs.readdir(directory);
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp'];
    
    return files
      .filter(file => imageExtensions.includes(path.extname(file).toLowerCase()))
      .map(file => ({
        name: path.basename(file, path.extname(file)),
        path: path.join(directory, file)
      }));
  }

  async ensureOutputDir() {
    try {
      await fs.access(this.options.outputDir);
    } catch {
      await fs.mkdir(this.options.outputDir, { recursive: true });
      this.log(`Created output directory: ${this.options.outputDir}`);
    }
  }

  async saveDiffImage(dataURL, filename) {
    const buffer = Buffer.from(dataURL.replace(/^data:image\/png;base64,/, ''), 'base64');
    const filepath = path.join(this.options.outputDir, filename);
    await fs.writeFile(filepath, buffer);
    this.log(`Saved diff image: ${filepath}`);
  }

  async saveStats(stats, filename) {
    const filepath = path.join(this.options.outputDir, filename);
    await fs.writeFile(filepath, JSON.stringify(stats, null, 2));
    this.log(`Saved stats: ${filepath}`);
  }

  async saveBatchSummary(results) {
    const summary = {
      totalComparisons: results.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      averageDifference: this.calculateAverageDifference(results),
      results: results,
      timestamp: new Date().toISOString(),
      options: this.options
    };
    
    const filepath = path.join(this.options.outputDir, 'batch-summary.json');
    await fs.writeFile(filepath, JSON.stringify(summary, null, 2));
    this.log(`Saved batch summary: ${filepath}`);
  }

  calculateAverageDifference(results) {
    const successfulResults = results.filter(r => r.success);
    if (successfulResults.length === 0) return 0;
    
    const total = successfulResults.reduce((sum, r) => sum + r.stats.diffPercentage, 0);
    return (total / successfulResults.length).toFixed(2);
  }

  printComparisonResults(stats, diffFilename) {
    console.log('\n=== COMPARISON RESULTS ===');
    console.log(`Total Pixels: ${stats.totalPixels.toLocaleString()}`);
    console.log(`Different Pixels: ${stats.diffPixels.toLocaleString()}`);
    console.log(`Difference: ${stats.diffPercentage}%`);
    console.log(`Similarity: ${stats.similarity}%`);
    console.log(`Dimensions: ${stats.dimensions.width} × ${stats.dimensions.height}`);
    console.log(`Threshold: ${stats.options.threshold}`);
    console.log(`Diff Image: ${path.join(this.options.outputDir, diffFilename)}`);
    console.log('===========================\n');
  }

  printBatchResults(results) {
    console.log('\n=== BATCH RESULTS ===');
    console.log(`Total Comparisons: ${results.length}`);
    console.log(`Successful: ${results.filter(r => r.success).length}`);
    console.log(`Failed: ${results.filter(r => !r.success).length}`);
    console.log(`Average Difference: ${this.calculateAverageDifference(results)}%`);
    
    if (this.options.verbose) {
      console.log('\nDetailed Results:');
      results.forEach((result, index) => {
        if (result.success) {
          console.log(`${index + 1}. ${result.file1} vs ${result.file2}: ${result.stats.diffPercentage}% diff`);
        } else {
          console.log(`${index + 1}. ${result.file1} vs ${result.file2}: FAILED - ${result.error}`);
        }
      });
    }
    
    console.log(`\nOutput directory: ${this.options.outputDir}`);
    console.log('====================\n');
  }

  log(message) {
    if (this.options.verbose || !this.options.batch) {
      console.log(message);
    }
  }
}

// Run CLI if called directly
if (require.main === module) {
  const cli = new ImageDiffCLI();
  cli.run().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

module.exports = ImageDiffCLI;