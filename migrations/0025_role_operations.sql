CREATE TABLE role_operations (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  operation TEXT NOT NULL CHECK (operation IN ('consultation-view','answer-draft-edit','answer-approve-reply','procedure-draft-edit','procedure-approve','client-and-employee-register','evidence-register','subsidy-candidate-view-update','ai-usage-record-view','user-manage','organization-manage','role-manage','data-upload')),
  visibility TEXT NOT NULL CHECK (visibility IN ('tenant','viewable-organizations')),
  PRIMARY KEY(role_id, operation)
);
