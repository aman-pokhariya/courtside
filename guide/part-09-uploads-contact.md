# Part 9: Uploads and the contact form

**At the end of this part** you can upload your photo, your resume and project screenshots from the dashboard, and visitors' messages arrive in your inbox, without the site storing anything about them.

---

## Things you do by hand

### Cloudinary, for images and your resume

1. Sign up at https://cloudinary.com. The free plan is plenty.
2. Open the Cloudinary console, click the **gear icon (Settings)**, then **API Keys**. Copy three things: the **Cloud name**, the **API Key** and the **API Secret**.
3. Paste them into `server/.env`:

   ```
   CLOUDINARY_CLOUD_NAME=your-cloud-name
   CLOUDINARY_API_KEY=123456789012345
   CLOUDINARY_API_SECRET=abcDEF...
   ```

4. **Turn on PDF delivery**, or your resume link won't open. Go to *Settings* > *Security*, tick **Allow delivery of PDF and ZIP files**, and save. Free Cloudinary accounts block PDF links until you do this.
5. Restart `npm run dev`. On the dashboard overview, **Image and resume uploads** turns green.
6. Go to *Profile*, upload your **photo** and your **resume (PDF)**, then click **Save profile**. Your photo appears in the hero, and a **Resume** button appears next to "Get in touch".

### Resend, for contact-form emails

1. Sign up at https://resend.com **with the email address where you want to receive messages**.
2. Go to **API Keys** > **Create API Key**. Give it "Sending access" and copy it. It's shown only once.
3. Paste into `server/.env`:

   ```
   RESEND_API_KEY=re_AbC123...
   CONTACT_TO_EMAIL=the-email-you-signed-up-to-resend-with@example.com
   ```

4. Restart `npm run dev`. **Contact form emails** turns green on the overview.
5. Open your site, fill in the contact form and send. Check your inbox, and the spam folder the first time.

Until you do this, the form still works locally: the message is printed in your terminal instead of emailed.

**Why must it be the same email?** Messages are sent from Resend's shared test address, `onboarding@resend.dev`, which may only send to your own Resend account email. That's exactly what a contact form needs. If you buy a domain later, you can verify it in Resend and send from your own address.

---

## The files in this part

| File | What it does |
|---|---|
| `server/src/config/cloudinary.js` | Connects to Cloudinary, uploads and deletes files |
| `server/src/middleware/upload.js` | Multer: reads the uploaded file, checks its type and size |
| `server/src/controllers/upload.controller.js` | `POST /api/admin/upload` |
| `server/src/utils/files.js` | Deletes old files when they're replaced or removed |
| `client/src/pages/admin/components/ImageUpload.jsx` | The upload box in the dashboard |
| `client/src/lib/images.js` | Asks Cloudinary for the right image size and format |
| `server/src/controllers/contact.controller.js` | Emails a contact message through Resend |
| `client/src/pages/public/sections/Contact.jsx` | The contact form visitors use |

---

## How uploads work

### Why not keep files on our own server?

Render's free servers have no permanent disk. Every restart or deploy starts from a clean copy, so uploaded files would vanish. Cloudinary stores them permanently and serves them from fast servers worldwide.

### The journey of an upload

```
1. You pick a photo in the dashboard
2. ImageUpload sends it to POST /api/admin/upload as multipart/form-data
3. requireAdmin        is this the admin?                       (Part 6)
4. requireCloudinary   are the Cloudinary keys set?
5. Multer              read the file into memory, check type and size
6. uploadFile          send it to Cloudinary, which answers with its address
7. The API answers     { url: "https://res.cloudinary.com/...jpg", publicId: "portfolio/abc123" }
8. The form keeps that value. Nothing is linked until you click Save.
9. Save stores { url, publicId } in MongoDB, and the old photo is deleted from Cloudinary.
```

### multipart/form-data and Multer

JSON can't carry files efficiently, so uploads use **multipart/form-data**, the format browsers use for file inputs:

```js
// client/src/api/admin.js
const form = new FormData();
form.append('file', file);
return api.post('/admin/upload', form);
```

On the server, **Multer** reads that format:

```js
export const uploadSingleFile = multer({
  storage: multer.memoryStorage(),                // keep it in memory, never on disk
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },// 5 MB and one file at most
  fileFilter(req, file, callback) {
    if (ALLOWED_TYPES.includes(file.mimetype)) return callback(null, true);
    callback(new HttpError(400, 'Only JPG, PNG, WebP, GIF or AVIF images and PDF files are allowed'));
  },
}).single('file');
```

A file over 5 MB is rejected with status 413, and the dashboard also checks the size before uploading, so you get the message straight away.

### Sending to Cloudinary

```js
cloudinary.uploader.upload_stream(
  { folder: 'portfolio', resource_type: 'image' },
  (error, result) => (error ? reject(error) : resolve(result)),
).end(buffer);
```

Cloudinary treats PDFs as images too, so one setting covers both. It also refuses files that aren't really images or PDFs, even if someone renames them.

### Never leaving old files behind

`utils/files.js` notes which files a document used **before** saving, and deletes any that were replaced or removed **after** saving. Deleting a project deletes its cover image as well. That's why every file is stored with its `publicId`.

The one exception: if you upload a file and then click **Cancel** instead of Save, that file stays in Cloudinary unused. You can delete such leftovers in Cloudinary's Media Library, in the `portfolio` folder.

### Cloudinary resizes images for you

Adding instructions to a Cloudinary URL changes the image it sends. `lib/images.js` uses this:

| Helper | Instructions | Result |
|---|---|---|
| `coverImage` | `c_fill,w_960,h_540,f_auto,q_auto` | Project covers cropped to 16:9 |
| `avatarImage` | `c_fill,w_640,h_640,g_face,f_auto,q_auto` | A square photo centred on your face |
| `thumbnailImage` | `c_fill,w_720,h_450,f_auto,q_auto` | Certificate thumbnails |

`f_auto` picks the best format each browser supports, and `q_auto` picks a quality that looks good at the smallest size. A 4 MB phone photo might arrive as 80 KB.

---

## How the contact form works

```
Visitor fills the form
  → POST /api/public/contact
  → contactLimiter          at most 5 messages per hour from one address
  → validate(contactSchema) name, email and message checked by Zod
  → sendContactMessage      honeypot check, then Resend emails it to you
  → "Thanks! Your message has been sent."
```

**Nothing is saved.** There's no messages collection, and the controller never touches the database. One of the automated tests counts the database collections before and after sending a message, and checks the number doesn't change.

### The email

```js
await resend.emails.send({
  from: 'Portfolio Contact <onboarding@resend.dev>',
  to: [config.CONTACT_TO_EMAIL],
  replyTo: email,                         // "Reply" in your inbox answers the visitor
  subject: `Portfolio message from ${name}`,
  text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
});
```

The email is plain text, so nothing a visitor types can become HTML or a link in it. The Zod rule also keeps the name on one line, so it can't sneak extra lines into the subject.

### The honeypot

The form has a hidden field called `website`. People never see it. Spam bots fill in every field they find, so when `website` has a value, the server answers "Thanks!" and sends nothing. The bot thinks it worked and moves on.

### Why Resend instead of Gmail?

Many tutorials use Nodemailer with Gmail, which sends through **SMTP** (ports 25, 465 or 587). Since September 2025, Render's free plan blocks those ports to stop spam, so SMTP would silently time out after deploying. Resend sends over normal HTTPS, which works everywhere.

### What's private and what's public

- Visitors never get accounts, cookies or tracking. The only cookie on the site is your admin login.
- Their message goes to your inbox and nowhere else.
- Your email shows on the site only if you fill in *Public email* in your profile. Your phone number isn't on the new site at all.

---

## Check that it works

- [ ] Both setup rows on the overview are green.
- [ ] Your photo shows in the hero, and the **Resume** button opens your PDF.
- [ ] Replacing your photo removes the old one from Cloudinary's Media Library.
- [ ] A test message arrives in your inbox, and *Reply* goes to the address you typed.

## If something goes wrong

| Problem | Fix |
|---|---|
| "Uploads are not set up yet" | A Cloudinary key is missing, or you didn't restart `npm run dev` after editing `.env`. |
| The resume link shows an error or "Failed to load PDF document" | Turn on **Allow delivery of PDF and ZIP files** in Cloudinary's Security settings, then upload the PDF again. |
| "Cloudinary could not save the file: Invalid image file" | The file is damaged or isn't really an image or PDF. |
| The terminal shows `You can only send testing emails to your own email address` | `CONTACT_TO_EMAIL` must be the email you signed up to Resend with. |
| The email is in spam | Mark it "Not spam" once, and future messages land in your inbox. |

## Questions you might be asked

**What is multipart/form-data?** The request format browsers use to send files. It splits the body into parts, so binary files and text fields travel together.

**Why upload to Cloudinary instead of saving files on your server?** Free hosting has no permanent disk, so files would disappear on restart. Cloudinary also serves and resizes images through a fast global network.

**Why store the publicId?** It's Cloudinary's name for the file, which we need to delete it when it's replaced, so storage doesn't fill up with unused files.

**What is a honeypot field?** A hidden form field that people never fill in but bots do, so the server can quietly ignore bot submissions.

**How do you prove the site doesn't store visitor data?** There's no model or collection for messages, the contact controller never calls the database, and an automated test checks that sending a message doesn't add anything.

**Why not send email through Gmail SMTP?** Render's free plan blocks SMTP ports, so the email would never leave the server. Resend uses an HTTPS API instead.
