# TODO

## Central project document storage

- [ ] Move central document content out of PostgreSQL into private object storage; keep document metadata and an object key in `project_documents`.
- [ ] Add a migration path for existing document versions and verify content hashes after transfer.
- [ ] Preserve authenticated project-member access, version history, and document deletion behavior without exposing public object URLs.
- [ ] Define retention and cleanup for deleted documents and failed or interrupted migrations.
- [ ] Configure storage credentials and bucket/container settings through deployment secrets, and document backup and recovery procedures.
