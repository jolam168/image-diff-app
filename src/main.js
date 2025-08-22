const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs').promises;
const { compareImages } = require('./image-processor');

class ImageDiffApp {
  constructor() {
    this.mainWindow = null;
    this.setupApp();
  }

  setupApp() {
    app.whenReady().then(() => {
      this.createWindow();
      this.setupIpcHandlers();
    });

    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') app.quit();
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        this.createWindow();
      }
    });
  }

  createWindow() {
    this.mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      minWidth: 800,
      minHeight: 600,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, 'preload.js')
      },
      titleBarStyle: 'hiddenInset', // macOS native style
      show: false
    });

    this.mainWindow.loadFile('src/index.html');
    
    this.mainWindow.once('ready-to-show', () => {
      this.mainWindow.show();
    });

    if (process.argv.includes('--dev')) {
      this.mainWindow.webContents.openDevTools();
    }
  }

  setupIpcHandlers() {
    // Handle file selection
    ipcMain.handle('select-files', async () => {
      const result = await dialog.showOpenDialog(this.mainWindow, {
        title: 'Select Images to Compare',
        properties: ['openFile', 'multiSelections'],
        filters: [
          { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      });
      return result;
    });

    // Handle image comparison
    ipcMain.handle('compare-images', async (event, imagePath1, imagePath2, options = {}) => {
      try {
        const result = await compareImages(imagePath1, imagePath2, options);
        return { success: true, data: result };
      } catch (error) {
        console.error('Comparison error:', error);
        return { success: false, error: error.message };
      }
    });

    // Handle batch comparison
    ipcMain.handle('compare-batch', async (event, imagePairs, options = {}) => {
      const results = [];
      
      for (let i = 0; i < imagePairs.length; i++) {
        const [path1, path2] = imagePairs[i];
        try {
          const result = await compareImages(path1, path2, options);
          results.push({
            success: true,
            pair: [path1, path2],
            data: result
          });
        } catch (error) {
          results.push({
            success: false,
            pair: [path1, path2],
            error: error.message
          });
        }
        
        // Send progress update
        event.sender.send('batch-progress', {
          current: i + 1,
          total: imagePairs.length,
          results: results.slice()
        });
      }
      
      return results;
    });

    // Handle saving diff image
    ipcMain.handle('save-diff-image', async (event, diffData, defaultName = 'diff.png') => {
      const result = await dialog.showSaveDialog(this.mainWindow, {
        title: 'Save Difference Image',
        defaultPath: defaultName,
        filters: [
          { name: 'PNG Images', extensions: ['png'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      });

      if (!result.canceled && result.filePath) {
        try {
          const buffer = Buffer.from(diffData.replace(/^data:image\/png;base64,/, ''), 'base64');
          await fs.writeFile(result.filePath, buffer);
          return { success: true, path: result.filePath };
        } catch (error) {
          return { success: false, error: error.message };
        }
      }
      
      return { success: false, canceled: true };
    });

    // Handle getting image as data URL
    ipcMain.handle('get-image-data-url', async (event, filePath) => {
      try {
        const data = await fs.readFile(filePath);
        const ext = path.extname(filePath).toLowerCase();
        let mimeType = 'image/png';
        
        switch(ext) {
          case '.jpg':
          case '.jpeg':
            mimeType = 'image/jpeg';
            break;
          case '.webp':
            mimeType = 'image/webp';
            break;
          case '.gif':
            mimeType = 'image/gif';
            break;
        }
        
        return `data:${mimeType};base64,${data.toString('base64')}`;
      } catch (error) {
        throw new Error(`Failed to read image: ${error.message}`);
      }
    });

    // Handle saving stats as JSON
    ipcMain.handle('save-stats', async (event, stats, defaultName = 'comparison-stats.json') => {
      const result = await dialog.showSaveDialog(this.mainWindow, {
        title: 'Save Comparison Statistics',
        defaultPath: defaultName,
        filters: [
          { name: 'JSON Files', extensions: ['json'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      });

      if (!result.canceled && result.filePath) {
        try {
          await fs.writeFile(result.filePath, JSON.stringify(stats, null, 2));
          return { success: true, path: result.filePath };
        } catch (error) {
          return { success: false, error: error.message };
        }
      }
      
      return { success: false, canceled: true };
    });
  }
}

// Initialize app
new ImageDiffApp();