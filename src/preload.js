const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // File operations
  selectFiles: () => ipcRenderer.invoke('select-files'),
  
  // Image comparison
  compareImages: (path1, path2, options) => 
    ipcRenderer.invoke('compare-images', path1, path2, options),
  
  compareBatch: (imagePairs, options) => 
    ipcRenderer.invoke('compare-batch', imagePairs, options),
  
  // Event listeners
  onBatchProgress: (callback) => 
    ipcRenderer.on('batch-progress', callback),
  
  removeBatchProgressListener: (callback) => 
    ipcRenderer.removeListener('batch-progress', callback),
  
  // Save operations  
  saveDiffImage: (diffData, defaultName) => 
    ipcRenderer.invoke('save-diff-image', diffData, defaultName),
  
  saveStats: (stats, defaultName) => 
    ipcRenderer.invoke('save-stats', stats, defaultName),
  
  // Utility functions
  getImageAsDataURL: (filePath) => 
    ipcRenderer.invoke('get-image-data-url', filePath)
});