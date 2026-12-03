import mongoose from 'mongoose';

const gasCylinderSchema = new mongoose.Schema({
  familyId: {
    type: String,
    required: true,
    index: true,
  },
  provider: {
    type: String,
    enum: ['Indane', 'HP Gas', 'Bharat Gas', 'Other'],
    default: 'Indane',
  },
  consumerNumber: {
    type: String,
    default: '',
    trim: true,
  },
  agencyPhone: {
    type: String,
    default: '',
    trim: true,
  },
  status: {
    type: String,
    enum: ['spare', 'in_use', 'booked', 'empty'],
    default: 'in_use',
  },
  deliveredDate: {
    type: Date,
    default: null,
  },
  startedUsingDate: {
    type: Date,
    default: null,
  },
  emptyDate: {
    type: Date,
    default: null,
  },
  expectedDays: {
    type: Number,
    default: 45,
    min: 1,
    max: 365,
  },
  daysLasted: {
    type: Number,
    default: null,
  },
  pricePaid: {
    type: Number,
    default: 0,
    min: 0,
  },
  notes: {
    type: String,
    default: '',
  },
  createdBy: {
    type: String,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.models.GasCylinder || mongoose.model('GasCylinder', gasCylinderSchema);
