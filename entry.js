// These requires must remain conditional. The desktop tree imports Electron and Node.
const { Platform } = require('obsidian');
module.exports = Platform.isMobile ? require('./mobile') : require('./main');
