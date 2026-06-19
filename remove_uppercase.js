const fs = require('fs');
const path = require('path');

function walkDir(dir, callback) {
    fs.readdirSync(dir).forEach(f => {
        const dirPath = path.join(dir, f);
        const isDirectory = fs.statSync(dirPath).isDirectory();
        isDirectory ? walkDir(dirPath, callback) : callback(dirPath);
    });
}

const dirsToSearch = ['./src/app/dashboard', './src/components'];

dirsToSearch.forEach(dir => {
    if (!fs.existsSync(dir)) return;
    walkDir(dir, (filePath) => {
        if (!filePath.endsWith('.tsx') && !filePath.endsWith('.ts')) return;
        
        let content = fs.readFileSync(filePath, 'utf8');
        
        // Match className strings and remove 'uppercase'
        const regex = /(className\s*=\s*(["']|`|{`))(.*?)\b(uppercase)\b(.*?)\2/g;
        let modified = false;
        
        let newContent = content.replace(regex, (match, prefix, quote, before, uppercase, after) => {
            modified = true;
            // Clean up double spaces that might be left
            let newClasses = (before + after).replace(/\s+/g, ' ').trim();
            return prefix + newClasses + quote;
        });

        // Also check if 'uppercase' is used outside of regex groups but inside className templates
        // A simpler approach: just replace all word-bounded 'uppercase' inside strings that look like classNames.
        // Actually, just replacing \buppercase\b globally with empty string, but ONLY if it's inside a className string is tricky.
        // Let's do a simpler regex: replace ' uppercase ' with ' ', ' uppercase"' with '"', '"uppercase ' with '"'
        // Basically \b(uppercase)\b inside className=...
        
        // Let's just use a simple regex that removes 'uppercase' from className strings
        // Actually, Tailwind classes are sometimes inside clsx() or cn() like: cn("uppercase", ...)
        // So a global replace of 'uppercase' (with word boundaries) IF it's likely a tailwind class.
        
        if (content !== newContent) {
            fs.writeFileSync(filePath, newContent, 'utf8');
            console.log(`Updated ${filePath}`);
        }
    });
});
