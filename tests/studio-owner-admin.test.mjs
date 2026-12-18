import test from 'node:test';
import assert from 'node:assert/strict';
import {isVerifiedStudioOwner,studioExpiry,membershipFromForm} from '../assets/studio-owner-admin.mjs';
test('only the verified owner signed in via Google is an admin',()=>{
 const token={signInProvider:'google.com',claims:{email:'info@jamaldrenthe.com',email_verified:true}};
 assert.ok(isVerifiedStudioOwner(token));
 assert.ok(!isVerifiedStudioOwner({...token,signInProvider:'password'}));
 assert.ok(!isVerifiedStudioOwner({...token,claims:{...token.claims,email_verified:false}}));
 assert.ok(!isVerifiedStudioOwner({...token,claims:{...token.claims,email:'other@jamaldrenthe.com'}}));
});
test('approval is separate from billing, and expiry is inclusive in Amsterdam',()=>{
 assert.deepEqual(membershipFromForm('approved','none','studio',''),{decision:'approved',subscription:'none',plan:null,expiresAt:null});
 assert.throws(()=>membershipFromForm('pending','active','studio','2027-01-03'));
 assert.throws(()=>membershipFromForm('approved','active','studio','2026-02-31'));
 assert.equal(new Date(studioExpiry('2026-12-31')).toISOString(),'2026-12-31T23:00:00.000Z');
 assert.equal(new Date(studioExpiry('2026-07-14')).toISOString(),'2026-07-14T22:00:00.000Z');
 assert.throws(()=>membershipFromForm('approved','active','studio','2026-06-01',Date.parse('2026-12-01')));
});
