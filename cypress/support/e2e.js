import './commands';
import 'cypress-mochawesome-reporter/register';

require('cypress-xpath');

Cypress.on('uncaught:exception', (err) => {

  const ignored = [
    'google is not defined',
    'hasPlugin is not a function',
    'Cannot read properties of undefined',
    'Script error',
    'ResizeObserver loop limit exceeded',
    '$digest already in progress',
    'postMessage'
  ];
  if (ignored.some((text) => String(err.message || '').includes(text))) return false;
  return true;
});
