// The single profile document: name, headline, bio, photo, resume and links.
import { Profile } from '../models/Profile.js';
import { deleteReplacedFiles, fileIds } from '../utils/files.js';

const PROFILE_FILES = ['avatar', 'resume'];

// GET /api/admin/profile
export async function getProfile(req, res) {
  res.json(await Profile.findOne().lean());
}

// PUT /api/admin/profile: creates the profile the first time, updates it after that.
export async function updateProfile(req, res) {
  const profile = (await Profile.findOne()) ?? new Profile();
  const filesBefore = fileIds(profile, PROFILE_FILES);
  profile.set(req.body);
  await profile.save();
  await deleteReplacedFiles(filesBefore, profile, PROFILE_FILES);
  res.json(profile);
}
