import { Schema } from 'mongoose';

// A file stored on Cloudinary. `url` is what we display. `publicId` lets us delete it later.
export const fileSchema = new Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false },
);

// timestamps adds createdAt and updatedAt. versionKey: false hides Mongoose's internal "__v" field.
export const schemaOptions = { timestamps: true, versionKey: false };
