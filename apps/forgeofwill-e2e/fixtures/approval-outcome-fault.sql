CREATE FUNCTION forge_e2e_reject_approval_save() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.applied AND NEW."reviewNote" = 'Forge test transaction rollback' THEN
    RAISE EXCEPTION 'Forge E2E injected an approval outcome write failure';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER forge_e2e_reject_approval_save
BEFORE UPDATE ON ai_change
FOR EACH ROW EXECUTE FUNCTION forge_e2e_reject_approval_save();
