-- Désactive les comptes de démonstration sans supprimer leur historique ou leurs rattachements.
UPDATE user_accounts
SET active = FALSE,
    approval_status = 'DISABLED',
    deactivated_at = COALESCE(deactivated_at, CURRENT_TIMESTAMP)
WHERE email LIKE '%@demo.local'
   OR email LIKE '%@digin.demo'
   OR email IN (
       'carlos.n1@diginfactory.com',
       'cesar.n2@diginfactory.com',
       'employe@diginfactory.com',
       'comptable@diginfactory.com',
       'adjoint@diginfactory.com',
       'dg@diginfactory.com'
   );
