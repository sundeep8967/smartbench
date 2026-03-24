const fs = require('fs');

const filesToPatchDialogs = [
  'src/components/employees/edit-employee-dialog.tsx',
  'src/components/projects/edit-project-dialog.tsx',
  'src/components/employees/delete-invite-button.tsx' // Uses AlertDialog
];

const filesToPatchActions = [
  'src/components/employees/delete-employee-button.tsx',
  'src/components/projects/delete-project-button.tsx',
  'src/components/employees/resend-invite-button.tsx'
];

// For Dialogs, we replace the <DialogTrigger> block with cloneElement logic.
// We also need to add cloneElement and isValidElement to the React import.
filesToPatchDialogs.forEach(file => {
  if (!fs.existsSync(file)) return;
  let content = fs.readFileSync(file, 'utf8');
  
  if (!content.includes('cloneElement')) {
    content = content.replace(/import \{ useState \}/, 'import { useState, cloneElement, isValidElement }');
  }

  // Replace DialogTrigger asChild blocks
  // They look like: <DialogTrigger asChild>\n {trigger ? trigger : ( ... )} \n</DialogTrigger>
  const triggerRegex = /<([A-Za-z]*DialogTrigger|DialogTrigger) asChild>\s*\{trigger \? trigger : \(\s*([\s\S]*?)\s*\)\}\s*<\/\1>/g;
  
  if (triggerRegex.test(content)) {
      content = content.replace(triggerRegex, `{trigger && isValidElement(trigger) ? cloneElement(trigger as React.ReactElement, { onSelect: (e: any) => { e.preventDefault(); setOpen(true); if ((trigger as React.ReactElement).props.onSelect) (trigger as React.ReactElement).props.onSelect(e); }, onClick: (e: any) => { setOpen(true); if ((trigger as React.ReactElement).props.onClick) (trigger as React.ReactElement).props.onClick(e); } }) : <$1 asChild>$2</$1>}`);
      fs.writeFileSync(file, content);
      console.log(`Patched Dialog: ${file}`);
  }
  
  // Also handle cases where trigger logic is different, e.g. edit-employee-dialog:
  // <DialogTrigger asChild> {trigger ? ( trigger ) : ( <Button... /> )} </DialogTrigger>
  const triggerRegex2 = /<([A-Za-z]*DialogTrigger|DialogTrigger) asChild>[\s]*\{trigger \? \([\s]*trigger[\s]*\) : \([\s]*([\s\S]*?)[\s]*\)\}[\s]*<\/\1>/g;
  if (triggerRegex2.test(content)) {
     content = content.replace(triggerRegex2, `{trigger && isValidElement(trigger) ? cloneElement(trigger as React.ReactElement, { onSelect: (e: any) => { e.preventDefault(); setOpen(true); if ((trigger as React.ReactElement).props.onSelect) (trigger as React.ReactElement).props.onSelect(e); }, onClick: (e: any) => { setOpen(true); if ((trigger as React.ReactElement).props.onClick) (trigger as React.ReactElement).props.onClick(e); } }) : <$1 asChild>$2</$1>}`);
      fs.writeFileSync(file, content);
      console.log(`Patched Dialog format 2: ${file}`);
  }
});

// For pure Action buttons (no Dialog state), we replace the wrapper div block
filesToPatchActions.forEach(file => {
  if (!fs.existsSync(file)) return;
  let content = fs.readFileSync(file, 'utf8');
  
  if (!content.includes('cloneElement')) {
    content = `import { cloneElement, isValidElement } from "react";\n` + content;
  }
  
  // Determine the handler name (handleDelete, handleResend)
  let handlerName = 'handleDelete';
  if (file.includes('resend')) handlerName = 'handleResend';
  
  const divRegex = new RegExp(`if \\(trigger\\) \\{\\s*return \\(\\s*<div onClick=\\{${handlerName}\\}>\\s*\\{trigger\\}\\s*<\\/div>\\s*\\);\\s*\\}`, 'g');
  
  if (divRegex.test(content)) {
      const replacement = `if (trigger && isValidElement(trigger)) { return cloneElement(trigger as React.ReactElement, { onSelect: (e: any) => { e.preventDefault(); ${handlerName}(); if ((trigger as React.ReactElement).props.onSelect) (trigger as React.ReactElement).props.onSelect(e); }, onClick: (e: any) => { ${handlerName}(); if ((trigger as React.ReactElement).props.onClick) (trigger as React.ReactElement).props.onClick(e); } }); }`;
      content = content.replace(divRegex, replacement);
      fs.writeFileSync(file, content);
      console.log(`Patched Action: ${file}`);
  }
});

console.log('Script completed.');
