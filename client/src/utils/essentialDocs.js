/**
 * Centralized Age-Smart & Family-Accurate Essential Documents Utility
 * Used by both DashboardPage ("All Essential" & "Personal Essential") and MemberProfilePage.
 */

export function isMinorMember(member) {
  if (!member) return false;

  if (member.dateOfBirth) {
    const dob = new Date(member.dateOfBirth);
    if (!Number.isNaN(dob.getTime())) {
      const age = (Date.now() - dob.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
      return age < 18;
    }
  }

  const rel = (member.relationship || '').toLowerCase();
  if (member.role !== 'ADMIN' && /\b(kid|child|baby|infant|minor|grandson|granddaughter|nephew|niece)\b/.test(rel)) {
    return true;
  }

  return false;
}

function getDocSearchText(doc) {
  return `${doc.title || ''} ${doc.category || ''} ${doc.tags?.join(' ') || ''}`.toLowerCase();
}

export function findEssentialMatch(docs = [], type, member = null) {
  if (type === 'health' && member?.healthInsurancePolicy && member.healthInsurancePolicy !== 'Not set') {
    const healthDoc = docs.find((d) => {
      const text = getDocSearchText(d);
      return text.includes('health') || text.includes('mediclaim') || text.includes('ayushman') || text.includes('abha') || text.includes('insurance');
    });
    return { present: true, doc: healthDoc || null, value: member.healthInsurancePolicy };
  }

  if (!docs || docs.length === 0) {
    return { present: false, doc: null, value: null };
  }

  const doc = docs.find((d) => {
    const text = getDocSearchText(d);
    const isMed = /\b(prescription|hospital|clinic|doctor|medicine|dawai|parchi|parcha|discharge|health|medical|insurance|mediclaim|ayushman|abha)\b/i.test(text);

    if (type === 'aadhaar') {
      return text.includes('aadhaar') || text.includes('adhar') || text.includes('uid');
    }
    if (type === 'pan') {
      return text.includes('pan') || text.includes('nsdl') || text.includes('uti');
    }
    if (type === 'dl_voter') {
      if (isMed) return false;
      return (
        text.includes('passport') ||
        text.includes('visa') ||
        text.includes('voter') ||
        /\b(driving licen[cs]e|driver licen[cs]e|driving|\bdl\b|\brc\b|vehicle rc|vehicle)\b/i.test(text)
      );
    }
    if (type === 'health') {
      return (
        text.includes('health') ||
        text.includes('mediclaim') ||
        text.includes('ayushman') ||
        text.includes('abha') ||
        text.includes('medical') ||
        (text.includes('insurance') && !text.includes('car') && !text.includes('bike') && !text.includes('vehicle'))
      );
    }
    if (type === 'birth_school') {
      return (
        text.includes('birth') ||
        text.includes('janam') ||
        text.includes('school') ||
        text.includes('marksheet') ||
        text.includes('bonafide') ||
        text.includes('admission')
      );
    }
    if (type === 'ration') {
      return text.includes('ration') || text.includes('parivar') || text.includes('family id') || text.includes('bpl');
    }
    if (type === 'property') {
      return text.includes('registry') || text.includes('deed') || text.includes('rent') || text.includes('agreement') || text.includes('property') || text.includes('khasra');
    }
    if (type === 'utility') {
      return text.includes('electricity') || text.includes('bijli') || text.includes('gas') || text.includes('water') || text.includes('pani') || text.includes('utility');
    }
    return false;
  });

  return { present: Boolean(doc), doc: doc || null, value: doc?.documentNumber || null };
}

/**
 * Age-smart Personal Essential status for a single member
 */
export function getMemberEssentialStatus(member, memberDocs = []) {
  const minor = isMinorMember(member);

  const aadhaar = findEssentialMatch(memberDocs, 'aadhaar', member);
  const health = findEssentialMatch(memberDocs, 'health', member);

  let items;
  if (minor) {
    const birthSchool = findEssentialMatch(memberDocs, 'birth_school', member);
    items = [
      {
        id: 'aadhaar',
        title: 'Aadhaar Card',
        badge: '🇮🇳 Baal Aadhaar',
        done: aadhaar.present,
        doc: aadhaar.doc,
        value: aadhaar.value,
        icon: '🪪',
        category: 'ID Cards',
        uploadTitle: 'Aadhaar Card',
        uploadCategory: 'ID Cards',
        desc: 'Child Aadhaar / UIDAI identity card',
      },
      {
        id: 'birth_school',
        title: 'Birth / School ID',
        badge: '🎓 Birth / School',
        done: birthSchool.present,
        doc: birthSchool.doc,
        value: birthSchool.value,
        icon: '🎓',
        category: 'Education',
        uploadTitle: 'Birth Certificate or School ID',
        uploadCategory: 'Education',
        desc: 'Birth certificate, school ID, or admission record',
      },
      {
        id: 'health',
        title: 'Health / ABHA Card',
        badge: '🏥 Health / ABHA',
        done: health.present,
        doc: health.doc,
        value: health.value,
        icon: '🏥',
        category: 'Medical & Health',
        uploadTitle: 'Health Insurance or ABHA Card',
        uploadCategory: 'Medical & Health',
        desc: 'Cashless hospital admission & medical coverage',
      },
    ];
  } else {
    const pan = findEssentialMatch(memberDocs, 'pan', member);
    const dlVoter = findEssentialMatch(memberDocs, 'dl_voter', member);
    items = [
      {
        id: 'aadhaar',
        title: 'Aadhaar Card',
        badge: '🇮🇳 Aadhaar (UIDAI)',
        done: aadhaar.present,
        doc: aadhaar.doc,
        value: aadhaar.value,
        icon: '🪪',
        category: 'ID Cards',
        uploadTitle: 'Aadhaar Card',
        uploadCategory: 'ID Cards',
        desc: 'Essential 12-digit identity & address KYC',
      },
      {
        id: 'pan',
        title: 'PAN Card',
        badge: '🔵 PAN Card',
        done: pan.present,
        doc: pan.doc,
        value: pan.value,
        icon: '💼',
        category: 'ID Cards',
        uploadTitle: 'PAN Card',
        uploadCategory: 'ID Cards',
        desc: 'Permanent Account Number for banking & taxes',
      },
      {
        id: 'dl_voter',
        title: 'DL / Voter / Passport',
        badge: '🚗 DL / Voter / Passport',
        done: dlVoter.present,
        doc: dlVoter.doc,
        value: dlVoter.value,
        icon: '🚗',
        category: 'ID Cards',
        uploadTitle: 'Driving License or Voter ID',
        uploadCategory: 'ID Cards',
        desc: 'Official photo ID & travel/driving proof',
      },
      {
        id: 'health',
        title: 'Health / Ayushman Card',
        badge: '🏥 ABHA / Health Card',
        done: health.present,
        doc: health.doc,
        value: health.value,
        icon: '🏥',
        category: 'Medical & Health',
        uploadTitle: 'Health Insurance Policy',
        uploadCategory: 'Medical & Health',
        desc: 'Cashless hospital admission & Mediclaim coverage',
      },
    ];
  }

  const missing = items.filter((i) => !i.done);
  const completedCount = items.length - missing.length;
  const progressPercent = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 100;

  return {
    isMinor: minor,
    items,
    missing,
    completedCount,
    total: items.length,
    progressPercent,
    isComplete: missing.length === 0,
  };
}

/**
 * Household Common Essential Documents (Joint Family Papers)
 */
export function getHouseholdEssentialStatus(allDocuments = []) {
  const ration = findEssentialMatch(allDocuments, 'ration');
  const property = findEssentialMatch(allDocuments, 'property');
  const utility = findEssentialMatch(allDocuments, 'utility');

  return [
    {
      id: 'ration',
      title: 'Ration / Family ID',
      done: ration.present,
      doc: ration.doc,
      icon: '🪪',
      category: 'ID Cards',
      uploadTitle: 'Ration Card',
      desc: 'Joint household ration or family ID card',
    },
    {
      id: 'property',
      title: 'Property / Rent Deed',
      done: property.present,
      doc: property.doc,
      icon: '🏠',
      category: 'Bank & Property',
      uploadTitle: 'Property Registry or Rent Agreement',
      desc: 'House registry, sale deed, or rent agreement',
    },
    {
      id: 'utility',
      title: 'Bijli / Gas Bill',
      done: utility.present,
      doc: utility.doc,
      icon: '⚡',
      category: 'Other',
      uploadTitle: 'Electricity or Gas Bill',
      desc: 'Consumer/CA number & address proof',
    },
  ];
}

/**
 * True Family-Wide Rollup ("All Essential"): sums each member's personal essential status
 */
export function getFamilyEssentialSummary(members = [], allDocuments = []) {
  const memberBreakdown = members.map((m) => {
    const mId = m._id?.toString();
    const memberDocs = allDocuments.filter(
      (d) => (d.assignedMember?._id || d.assignedMemberId || d.uploaderId)?.toString() === mId
    );
    const status = getMemberEssentialStatus(m, memberDocs);
    return {
      memberId: mId,
      name: m.name || 'Member',
      firstName: m.name?.split(' ')[0] || 'Member',
      ...status,
    };
  });

  const householdItems = getHouseholdEssentialStatus(allDocuments);

  // If no members loaded yet, fall back to evaluating allDocuments as a single set
  if (memberBreakdown.length === 0) {
    const fallback = getMemberEssentialStatus(null, allDocuments);
    return {
      ...fallback,
      isFamilyRollup: false,
      memberBreakdown: [],
      householdItems,
    };
  }

  const completedCount = memberBreakdown.reduce((sum, m) => sum + m.completedCount, 0);
  const total = memberBreakdown.reduce((sum, m) => sum + m.total, 0);
  const progressPercent = total > 0 ? Math.round((completedCount / total) * 100) : 100;
  const isComplete = completedCount === total;

  return {
    isFamilyRollup: true,
    items: householdItems,
    householdItems,
    memberBreakdown,
    completedCount,
    total,
    progressPercent,
    isComplete,
  };
}
