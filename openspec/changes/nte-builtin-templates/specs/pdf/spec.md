## ADDED Requirements

### Requirement: Night page of a template without an overview

When the template has no section with the role `overview`, the night page SHALL
print no overview heading: it SHALL start with its first part, and the footer
SHALL name that part. With a template that has the section, the page SHALL print
as before.

#### Scenario: The clock alone

- **WHEN** the PDF of «L'acqua sale» is built with «Open world Not the End»
- **THEN** «Se nessuno interviene» heads its page and names its footer, and
  «A colpo d'occhio» appears nowhere in the PDF

#### Scenario: Sabaoth unchanged

- **WHEN** the PDF of «L'Ancora di Sabaoth» is built with «Avventura» and each
  recorded set of options
- **THEN** its bytes are the same as before this change
