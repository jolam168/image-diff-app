class ImageDiffRenderer {
  constructor() {
    this.imageA = null;
    this.imageB = null;
    this.currentComparison = null;
    this.threshold = 0.1;
    
    this.initializeElements();
    this.setupEventListeners();
  }

  initializeElements() {
    // Main controls
    this.selectFilesBtn = document.getElementById('selectFilesBtn');
    this.batchModeBtn = document.getElementById('batchModeBtn');
    this.exportBtn = document.getElementById('exportBtn');
    
    // Threshold control
    this.thresholdSlider = document.getElementById('thresholdSlider');
    this.thresholdValue = document.getElementById('thresholdValue');
    
    // Image containers
    this.imageAContainer = document.getElementById('imageA');
    this.imageBContainer = document.getElementById('imageB');
    this.diffImageContainer = document.getElementById('diffImage');
    
    // Drop zones
    this.dropZoneA = document.getElementById('dropZoneA');
    this.dropZoneB = document.getElementById('dropZoneB');
    
    // Stats
    this.statsPanel = document.getElementById('statsPanel');
    this.statsGrid = document.getElementById('statsGrid');
    
    // Batch modal
    this.batchModal = document.getElementById('batchModal');
    this.selectBatchFilesBtn = document.getElementById('selectBatchFilesBtn');
    this.closeBatchModalBtn = document.getElementById('closeBatchModalBtn');
    this.batchProgressBar = document.getElementById('batchProgressBar');
    this.batchProgressFill = document.getElementById('batchProgressFill');
    this.batchResults = document.getElementById('batchResults');
  }

  setupEventListeners() {
    // File selection
    this.selectFilesBtn.addEventListener('click', () => this.selectFiles());
    
    // Batch mode
    this.batchModeBtn.addEventListener('click', () => this.showBatchModal());
    this.selectBatchFilesBtn.addEventListener('click', () => this.selectBatchFiles());
    this.closeBatchModalBtn.addEventListener('click', () => this.hideBatchModal());
    
    // Export
    this.exportBtn.addEventListener('click', () => this.exportResults());
    
    // Threshold control
    this.thresholdSlider.addEventListener('input', (e) => this.updateThreshold(e.target.value));
    
    // Drop zones
    this.setupDropZone(this.dropZoneA, 'A');
    this.setupDropZone(this.dropZoneB, 'B');
    
    // Batch progress listener
    window.electronAPI.onBatchProgress((event, progress) => {
      this.updateBatchProgress(progress);
    });
    
    // Modal backdrop click
    this.batchModal.addEventListener('click', (e) => {
      if (e.target === this.batchModal) {
        this.hideBatchModal();
      }
    });
  }

  setupDropZone(dropZone, side) {
    // Prevent default drag behaviors
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
      dropZone.addEventListener(eventName, this.preventDefaults, false);
    });

    // Highlight drop zone when item is dragged over it
    ['dragenter', 'dragover'].forEach(eventName => {
      dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'), false);
    });

    // Handle dropped files
    dropZone.addEventListener('drop', (e) => this.handleDrop(e, side), false);
    
    // Handle click to select
    dropZone.addEventListener('click', () => this.selectSingleImage(side));
  }

  preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  async handleDrop(e, side) {
    const files = Array.from(e.dataTransfer.files);
    const imageFile = files.find(file => file.type.startsWith('image/'));
    
    if (imageFile) {
      // For drag & drop, we need to use the file path if available
      // Otherwise, create a temporary object URL
      if (imageFile.path) {
        await this.loadImage(imageFile.path, side);
      } else {
        // Fallback for browsers that don't provide file.path
        const objectURL = URL.createObjectURL(imageFile);
        this.loadImageFromBlob(objectURL, imageFile.name, side);
      }
    }
  }

  loadImageFromBlob(objectURL, fileName, side) {
    const img = new Image();
    
    img.onload = () => {
      const container = side === 'A' ? this.imageAContainer : this.imageBContainer;
      container.innerHTML = `<img src="${objectURL}" class="image-display" alt="Image ${side}">`;
      
      if (side === 'A') {
        this.imageA = { path: fileName, dataURL: objectURL };
      } else {
        this.imageB = { path: fileName, dataURL: objectURL };
      }
      
      // Note: Blob-based images won't work with the comparison engine
      // that expects file paths. Show a message to use file selection instead.
      this.showError('Drag & drop detected. Please use "Select Images" button for full functionality.');
    };
    
    img.src = objectURL;
  }

  async selectFiles() {
    try {
      const result = await window.electronAPI.selectFiles();
      if (!result.canceled && result.filePaths.length >= 2) {
        await Promise.all([
          this.loadImage(result.filePaths[0], 'A'),
          this.loadImage(result.filePaths[1], 'B')
        ]);
      } else if (!result.canceled && result.filePaths.length === 1) {
        // Let user choose which side to load the single image to
        const side = this.imageA ? 'B' : 'A';
        await this.loadImage(result.filePaths[0], side);
      }
    } catch (error) {
      this.showError('Failed to select files: ' + error.message);
    }
  }

  async selectSingleImage(side) {
    try {
      const result = await window.electronAPI.selectFiles();
      if (!result.canceled && result.filePaths.length > 0) {
        await this.loadImage(result.filePaths[0], side);
      }
    } catch (error) {
      this.showError('Failed to select image: ' + error.message);
    }
  }

  async loadImage(filePath, side) {
    try {
      // Get data URL from main process
      const dataURL = await window.electronAPI.getImageAsDataURL(filePath);
      const img = new Image();
      
      img.onload = () => {
        const container = side === 'A' ? this.imageAContainer : this.imageBContainer;
        container.innerHTML = `<img src="${dataURL}" class="image-display" alt="Image ${side}">`;
        
        if (side === 'A') {
          this.imageA = { path: filePath, dataURL };
        } else {
          this.imageB = { path: filePath, dataURL };
        }
        
        // Auto-compare if both images are loaded
        if (this.imageA && this.imageB) {
          this.compareImages();
        }
      };
      
      img.onerror = () => {
        this.showError(`Failed to load image ${side}: Invalid image format`);
      };
      
      img.src = dataURL;
    } catch (error) {
      this.showError(`Failed to load image ${side}: ${error.message}`);
    }
  }

  async compareImages() {
    if (!this.imageA || !this.imageB) {
      return;
    }

    try {
      this.showLoading('Comparing images...');
      
      const options = {
        threshold: this.threshold,
        alpha: 0.1,
        antialiasing: true,
        includeAA: false
      };

      const result = await window.electronAPI.compareImages(
        this.imageA.path, 
        this.imageB.path, 
        options
      );

      if (result.success) {
        this.currentComparison = result.data;
        this.displayComparison(result.data);
        this.exportBtn.disabled = false;
      } else {
        this.showError('Comparison failed: ' + result.error);
      }
    } catch (error) {
      this.showError('Comparison error: ' + error.message);
    }
  }

  displayComparison(comparison) {
    // Display diff image
    this.diffImageContainer.innerHTML = 
      `<img src="${comparison.diff.dataURL}" class="image-display" alt="Difference">`;
    
    // Show stats
    this.displayStats(comparison.stats);
    this.statsPanel.style.display = 'block';
  }

  displayStats(stats) {
    const statsHTML = `
      <div class="stat-item">
        <div class="stat-label">Total Pixels</div>
        <div class="stat-value">${stats.totalPixels.toLocaleString()}</div>
      </div>
      <div class="stat-item">
        <div class="stat-label">Different Pixels</div>
        <div class="stat-value">${stats.diffPixels.toLocaleString()}</div>
      </div>
      <div class="stat-item">
        <div class="stat-label">Difference</div>
        <div class="stat-value">${stats.diffPercentage}%</div>
      </div>
      <div class="stat-item">
        <div class="stat-label">Similarity</div>
        <div class="stat-value">${stats.similarity}%</div>
      </div>
      <div class="stat-item">
        <div class="stat-label">Dimensions</div>
        <div class="stat-value">${stats.dimensions.width} × ${stats.dimensions.height}</div>
      </div>
      <div class="stat-item">
        <div class="stat-label">Threshold</div>
        <div class="stat-value">${stats.options.threshold}</div>
      </div>
    `;
    
    this.statsGrid.innerHTML = statsHTML;
  }

  updateThreshold(value) {
    this.threshold = parseFloat(value);
    this.thresholdValue.textContent = this.threshold.toFixed(2);
    
    // Re-compare if images are loaded
    if (this.imageA && this.imageB) {
      this.compareImages();
    }
  }

  showBatchModal() {
    this.batchModal.classList.add('show');
    this.batchResults.innerHTML = '';
    this.batchProgressBar.style.display = 'none';
  }

  hideBatchModal() {
    this.batchModal.classList.remove('show');
  }

  async selectBatchFiles() {
    try {
      const result = await window.electronAPI.selectFiles();
      if (!result.canceled && result.filePaths.length >= 2) {
        await this.processBatchComparison(result.filePaths);
      }
    } catch (error) {
      this.showError('Failed to select batch files: ' + error.message);
    }
  }

  async processBatchComparison(filePaths) {
    // Create pairs from consecutive files
    const pairs = [];
    for (let i = 0; i < filePaths.length - 1; i += 2) {
      if (filePaths[i + 1]) {
        pairs.push([filePaths[i], filePaths[i + 1]]);
      }
    }

    if (pairs.length === 0) {
      this.showError('Need at least 2 images for comparison');
      return;
    }

    this.batchProgressBar.style.display = 'block';
    this.batchProgressFill.style.width = '0%';
    this.batchResults.innerHTML = '<div class="loading">Processing batch comparison...</div>';

    const options = {
      threshold: this.threshold,
      alpha: 0.1,
      antialiasing: true,
      includeAA: false
    };

    try {
      await window.electronAPI.compareBatch(pairs, options);
    } catch (error) {
      this.showError('Batch processing failed: ' + error.message);
    }
  }

  updateBatchProgress(progress) {
    const percentage = (progress.current / progress.total) * 100;
    this.batchProgressFill.style.width = `${percentage}%`;
    
    if (progress.current === progress.total) {
      // Processing complete
      this.displayBatchResults(progress.results);
    }
  }

  displayBatchResults(results) {
    let html = `<h4>Batch Results (${results.length} comparisons)</h4>`;
    
    results.forEach((result, index) => {
      const [path1, path2] = result.pair;
      const fileName1 = path1.split('/').pop();
      const fileName2 = path2.split('/').pop();
      
      if (result.success) {
        html += `
          <div class="batch-item success">
            <div>
              <strong>${fileName1}</strong> vs <strong>${fileName2}</strong><br>
              <small>Difference: ${result.data.stats.diffPercentage}% | 
                     Similarity: ${result.data.stats.similarity}%</small>
            </div>
            <div>✓</div>
          </div>
        `;
      } else {
        html += `
          <div class="batch-item error">
            <div>
              <strong>${fileName1}</strong> vs <strong>${fileName2}</strong><br>
              <small style="color: #dc3545;">Error: ${result.error}</small>
            </div>
            <div>✗</div>
          </div>
        `;
      }
    });
    
    this.batchResults.innerHTML = html;
  }

  async exportResults() {
    if (!this.currentComparison) {
      return;
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    
    try {
      // Export diff image
      const diffResult = await window.electronAPI.saveDiffImage(
        this.currentComparison.diff.dataURL,
        `diff-${timestamp}.png`
      );
      
      if (diffResult.success) {
        // Export stats
        const statsResult = await window.electronAPI.saveStats(
          this.currentComparison.stats,
          `stats-${timestamp}.json`
        );
        
        if (statsResult.success) {
          this.showSuccess('Results exported successfully!');
        } else if (!statsResult.canceled) {
          this.showError('Failed to export stats: ' + statsResult.error);
        }
      } else if (!diffResult.canceled) {
        this.showError('Failed to export diff image: ' + diffResult.error);
      }
    } catch (error) {
      this.showError('Export failed: ' + error.message);
    }
  }

  showLoading(message) {
    this.diffImageContainer.innerHTML = `<div class="loading">${message}</div>`;
  }

  showError(message) {
    console.error(message);
    alert('Error: ' + message);
  }

  showSuccess(message) {
    console.log(message);
    // Could implement a toast notification here
    alert(message);
  }
}

// Initialize the application
const app = new ImageDiffRenderer();