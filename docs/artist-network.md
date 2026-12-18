# Studio 285 artiestennetwerk

`artist-network.js` is an isolated dashboard section, not another Firebase app.
Use the same Firebase Auth UID and the same full modular Firestore instance as the dashboard.
The lite Firebase SDK does not implement the realtime listeners used here.

```js
import { mountArtistNetwork } from './artist-network.js';
import * as firestore from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
const network = mountArtistNetwork(document.querySelector('#artist-network'), {
  db, uid: user.uid, firestore, approved: access.decision === 'approved' && access.subscription === 'active',
});
// Drive setApproved from the dashboard's active-member snapshot (including expiry),
// or dispose/recreate when switching users. Keep the existing owner exception.
network.setApproved(currentAccountCanUseStudio);
network.dispose(); // sign out, account switch or route unmount
```

Include `artist-network.css`. Define the outer tab shell and hide it when another tab
is selected. Set `approved` only from a successfully read active entitlement, including
an unexpired subscription, or the existing verified Studio owner. Firestore rules
always enforce the real eligibility, never this browser hint.

Integrate `artist-network.rules.fragment` into the canonical **Studio-285** rules
version already deployed to `jd-studio-285`; do not replace those rules with the
older landing rules or apply the fragment standalone. No composite indexes are
required. Do not initialize a new Firebase project.

The layout is inspired by the social timeline pattern from the user reference,
with a Studio-specific composer and comment thread instead of a copy of the
React Native prototype.

## Privacy and lifecycle

* `studioUsers/{uid}/artistNetwork/profile` is private and stores a random public alias ID.
* `artistNetworkOwners/{alias}` is a private binding containing the Firebase UID;
  only rules read it. Profile creation atomically pairs the binding and profile.
* `artistNetworkArtists/{alias}` contains only the chosen artist name and timestamps.
* `artistNetworkPosts/{post}` contains explicit status updates. Comments and likes
  have separate bounded subcollections under each post. Nobody gets account emails,
  usernames, login information, project or workspace records from the network feed.
* Feed, replies and likes require active memberships. News feed is chronological,
  limited to 25 recent posts, and at most one comment thread streams at a time.
* Signing in is not an opt-in to publish. Reacting requires a chosen network name;
  posting or commenting requires its own submission, with audience label.
* Changing an artist name changes future attribution; prior posts keep the previous
  name. Users can delete their own posts and comments. The owner can moderate deletes
  through Firestore even without being the author. Delete hides child data by rules but
  Firestore does not delete subcollections automatically. Administrative retention cleanup
  of inaccessible orphan comment and reaction documents is a separate maintenance job.
* This feed deliberately does not transmit files, folder contents, links with preview,
  private messages, addresses, or external user profiles.
