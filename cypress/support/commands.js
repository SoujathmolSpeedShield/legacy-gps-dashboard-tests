Cypress.Commands.add('orderedSteps', (...steps) => {
  return steps.reduce((chain, step) => chain.then(() => step()), cy.wrap(null, { log: false }));
});

Cypress.Commands.add('normalizeText', { prevSubject: 'element' }, (subject) => {
  return cy.wrap(subject).invoke('text').then((txt) => String(txt || '').replace(/\s+/g, ' ').trim());
});

Cypress.Commands.add('safeClick', { prevSubject: 'element' }, (subject, options = {}) => {
  return cy.wrap(subject).scrollIntoView().should('exist').click({ force: true, ...options });
});

Cypress.Commands.add('readLatestDownload', (extension = '.csv') => {
  return cy.task('latestDownload', { downloadsFolder: Cypress.config('downloadsFolder'), extension }).then((file) => {
    expect(file, 'download file exists').to.not.eq(null);
    return file.path;
  });
});
