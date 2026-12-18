import React, { createContext, useContext, useEffect, useState } from 'react';
import { Itinerary, TravellerExperience, ThreePlansResult, PlanType, HotelItem, FoodItem } from '../types/index.js';
import { INITIAL_EXPERIENCES } from '../data/mockData.js';
import { useAuth } from './AuthContext.js';
import { auth, db, isFirebaseConfigured, hasVerifiedFirebaseAuth, getFirebaseErrorMessage } from '../lib/firebase.js';
import { collection, doc, setDoc, getDoc, getDocs, deleteDoc, query, where } from 'firebase/firestore';

export type CloudSyncStatus = 'synced' | 'local_only' | 'error';

export interface SaveItineraryResult {
  savedLocally: boolean;
  syncedToCloud: boolean;
  error?: string;
}

interface TripContextType {
  savedItineraries: Itinerary[];
  currentItinerary: Itinerary | null;
  currentThreePlans: ThreePlansResult | null;
  favorites: string[];
  favoriteHotels: HotelItem[];
  favoriteFoods: FoodItem[];
  experiences: TravellerExperience[];
  cloudSyncStatus: CloudSyncStatus;
  cloudSyncError: string | null;
  setCurrentItinerary: (itinerary: Itinerary | null) => void;
  setCurrentThreePlans: (plans: ThreePlansResult | null) => void;
  selectPlan: (type: PlanType) => void;
  saveItinerary: (itinerary: Itinerary) => Promise<SaveItineraryResult>;
  deleteItinerary: (id: string) => Promise<void>;
  toggleFavorite: (destId: string) => void;
  isFavorite: (destId: string) => boolean;
  toggleFavoriteHotel: (hotel: HotelItem) => void;
  isFavoriteHotel: (hotelId: string) => boolean;
  toggleFavoriteFood: (food: FoodItem) => void;
  isFavoriteFood: (foodId: string) => boolean;
  saveHotelToTrip: (hotel: HotelItem, tripId?: string) => Promise<void>;
  removeHotelFromTrip: (hotelId: string, tripId?: string) => Promise<void>;
  saveFoodToTrip: (food: FoodItem, tripId?: string) => Promise<void>;
  removeFoodFromTrip: (foodId: string, tripId?: string) => Promise<void>;
  addExperience: (exp: TravellerExperience) => Promise<void>;
}

const TripContext = createContext<TripContextType | undefined>(undefined);

export const TripProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isFirebaseAuthenticated } = useAuth();
  const [currentItinerary, setCurrentItinerary] = useState<Itinerary | null>(() => {
    const saved = localStorage.getItem('yatrio_current_itinerary');
    return saved ? JSON.parse(saved) : null;
  });

  const [currentThreePlans, setCurrentThreePlans] = useState<ThreePlansResult | null>(() => {
    const saved = localStorage.getItem('yatrio_current_three_plans');
    return saved ? JSON.parse(saved) : null;
  });

  const [savedItineraries, setSavedItineraries] = useState<Itinerary[]>(() => {
    const local = localStorage.getItem('yatrio_saved_itineraries');
    return local ? JSON.parse(local) : [];
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    const favs = localStorage.getItem('yatrio_favorites');
    return favs ? JSON.parse(favs) : ['varanasi', 'goa'];
  });

  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('local_only');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  const favStayStorageKey = user?.uid ? `yatrio_favorite_hotels_${user.uid}` : 'yatrio_favorite_hotels_guest';
  const favFoodStorageKey = user?.uid ? `yatrio_favorite_foods_${user.uid}` : 'yatrio_favorite_foods_guest';

  const [favoriteHotels, setFavoriteHotels] = useState<HotelItem[]>(() => {
    try {
      const saved = localStorage.getItem('yatrio_favorite_hotels_guest');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [favoriteFoods, setFavoriteFoods] = useState<FoodItem[]>(() => {
    try {
      const saved = localStorage.getItem('yatrio_favorite_foods_guest');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const sh = localStorage.getItem(favStayStorageKey);
      const sf = localStorage.getItem(favFoodStorageKey);
      setFavoriteHotels(sh ? JSON.parse(sh) : []);
      setFavoriteFoods(sf ? JSON.parse(sf) : []);
    } catch {
      setFavoriteHotels([]);
      setFavoriteFoods([]);
    }
  }, [favStayStorageKey, favFoodStorageKey]);

  const [experiences, setExperiences] = useState<TravellerExperience[]>(() => {
    const exps = localStorage.getItem('yatrio_experiences');
    return exps ? JSON.parse(exps) : INITIAL_EXPERIENCES;
  });

  // Load community experiences from Firestore (`experiences` collection supports public reads)
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    let active = true;
    getDocs(collection(db, 'experiences'))
      .then((snap) => {
        if (!active || snap.empty) return;
        const cloudList: TravellerExperience[] = [];
        snap.forEach((docSnap) => {
          cloudList.push(docSnap.data() as TravellerExperience);
        });
        setExperiences((prev) => {
          const map = new Map(prev.map((e) => [e.id, e]));
          for (const ce of cloudList) {
            map.set(ce.id, ce);
          }
          return Array.from(map.values());
        });
      })
      .catch(() => {
        // Community experiences fall back silently to curated/local entries
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (currentThreePlans) {
      localStorage.setItem('yatrio_current_three_plans', JSON.stringify(currentThreePlans));
    }
  }, [currentThreePlans]);

  const selectPlan = (type: PlanType) => {
    if (!currentThreePlans) return;
    const chosen = currentThreePlans[type];
    if (chosen) {
      setCurrentItinerary(chosen);
    }
  };

  useEffect(() => {
    if (currentItinerary) {
      localStorage.setItem('yatrio_current_itinerary', JSON.stringify(currentItinerary));
    }
  }, [currentItinerary]);

  useEffect(() => {
    localStorage.setItem('yatrio_favorites', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem(favStayStorageKey, JSON.stringify(favoriteHotels));
  }, [favoriteHotels, favStayStorageKey]);

  useEffect(() => {
    localStorage.setItem(favFoodStorageKey, JSON.stringify(favoriteFoods));
  }, [favoriteFoods, favFoodStorageKey]);

  useEffect(() => {
    localStorage.setItem('yatrio_experiences', JSON.stringify(experiences));
  }, [experiences]);

  useEffect(() => {
    localStorage.setItem('yatrio_saved_itineraries', JSON.stringify(savedItineraries));
  }, [savedItineraries]);

  // Sync user itineraries & favorites ONLY when Firebase Auth holds a verified UID session
  useEffect(() => {
    const firestore = db;
    if (!isFirebaseAuthenticated || !hasVerifiedFirebaseAuth(user?.uid) || !firestore || !user) {
      setCloudSyncStatus('local_only');
      setCloudSyncError(null);
      return;
    }

    const activeUid = auth!.currentUser!.uid;
    let active = true;

    const fetchUserData = async () => {
      try {
        const q = query(collection(firestore, 'itineraries'), where('userId', '==', activeUid));
        const snapshot = await getDocs(q);
        const loaded: Itinerary[] = [];
        snapshot.forEach((docSnap) => {
          loaded.push(docSnap.data() as Itinerary);
        });
        if (active && loaded.length > 0) {
          setSavedItineraries((prev) => {
            const byId = new Map(prev.map((item) => [item.id, item]));
            for (const docItem of loaded) {
              byId.set(docItem.id, docItem);
            }
            return Array.from(byId.values());
          });
        }

        const userDocSnap = await getDoc(doc(firestore, 'users', activeUid));
        if (active && userDocSnap.exists()) {
          const data = userDocSnap.data();
          if (Array.isArray(data?.favoriteHotels)) {
            setFavoriteHotels(data.favoriteHotels);
          }
          if (Array.isArray(data?.favoriteFoods)) {
            setFavoriteFoods(data.favoriteFoods);
          }
        }
        if (active) {
          setCloudSyncStatus('synced');
          setCloudSyncError(null);
        }
      } catch (e: any) {
        if (active) {
          const msg = getFirebaseErrorMessage(e, 'Cloud synchronization failed');
          setCloudSyncStatus('error');
          setCloudSyncError(msg);
          console.warn('Firestore fetch failed, relying on local storage cache:', e);
        }
      }
    };

    fetchUserData();
    return () => { active = false; };
  }, [user?.uid, isFirebaseAuthenticated]);

  const syncUserFavoritesToFirestore = async (nextHotels: HotelItem[], nextFoods: FoodItem[]) => {
    if (!hasVerifiedFirebaseAuth(user?.uid) || !db || !auth?.currentUser) return;
    try {
      const cleanHotels = JSON.parse(JSON.stringify(nextHotels));
      const cleanFoods = JSON.parse(JSON.stringify(nextFoods));
      await setDoc(
        doc(db, 'users', auth.currentUser.uid),
        {
          favoriteHotels: cleanHotels,
          favoriteFoods: cleanFoods,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      setCloudSyncStatus('synced');
      setCloudSyncError(null);
    } catch (err: any) {
      setCloudSyncStatus('error');
      setCloudSyncError(getFirebaseErrorMessage(err, 'Failed to sync saved favorites to Firebase.'));
      console.warn('Firestore user favorites write failed:', err);
    }
  };

  const saveItinerary = async (itinerary: Itinerary): Promise<SaveItineraryResult> => {
    const updated: Itinerary = { ...itinerary, isSaved: true };
    setSavedItineraries((prev) => {
      const exists = prev.some((i) => i.id === updated.id);
      if (exists) {
        return prev.map((i) => (i.id === updated.id ? updated : i));
      }
      return [updated, ...prev];
    });

    if (currentItinerary?.id === updated.id) {
      setCurrentItinerary(updated);
    }

    if (hasVerifiedFirebaseAuth(user?.uid) && db && auth?.currentUser) {
      try {
        const uid = auth.currentUser.uid;
        const cleanItinerary = JSON.parse(JSON.stringify(updated));
        if (Array.isArray(cleanItinerary.discoveredPois) && cleanItinerary.discoveredPois.length > 50) {
          cleanItinerary.discoveredPois = cleanItinerary.discoveredPois.slice(0, 50);
        }
        await setDoc(doc(db, 'itineraries', updated.id), {
          ...cleanItinerary,
          userId: uid,
          ownerId: uid,
          cities: updated.destinations?.map((d) => d.name) || [updated.destination],
          totalDays: updated.totalDays,
          updatedAt: new Date().toISOString()
        });
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
        return { savedLocally: true, syncedToCloud: true };
      } catch (err: any) {
        const errMsg = getFirebaseErrorMessage(err, 'Failed to sync itinerary to Firebase.');
        setCloudSyncStatus('error');
        setCloudSyncError(errMsg);
        console.warn('Firestore write failed:', err);
        return { savedLocally: true, syncedToCloud: false, error: errMsg };
      }
    }

    setCloudSyncStatus('local_only');
    setCloudSyncError(null);
    return { savedLocally: true, syncedToCloud: false };
  };

  const deleteItinerary = async (id: string) => {
    setSavedItineraries((prev) => prev.filter((i) => i.id !== id));
    if (currentItinerary?.id === id) {
      setCurrentItinerary(null);
      localStorage.removeItem('yatrio_current_itinerary');
    }

    if (hasVerifiedFirebaseAuth(user?.uid) && db) {
      try {
        await deleteDoc(doc(db, 'itineraries', id));
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
      } catch (err: any) {
        setCloudSyncStatus('error');
        setCloudSyncError(getFirebaseErrorMessage(err, 'Failed to delete itinerary from Firebase.'));
        console.warn('Firestore delete failed:', err);
      }
    }
  };

  const toggleFavorite = (destId: string) => {
    setFavorites((prev) =>
      prev.includes(destId) ? prev.filter((id) => id !== destId) : [...prev, destId]
    );
  };

  const isFavorite = (destId: string) => favorites.includes(destId);

  const toggleFavoriteHotel = (hotel: HotelItem) => {
    setFavoriteHotels((prev) => {
      const exists = prev.some((h) => h.id === hotel.id);
      const next = exists ? prev.filter((h) => h.id !== hotel.id) : [hotel, ...prev];
      syncUserFavoritesToFirestore(next, favoriteFoods);
      return next;
    });
  };

  const isFavoriteHotel = (hotelId: string) => favoriteHotels.some((h) => h.id === hotelId);

  const toggleFavoriteFood = (food: FoodItem) => {
    setFavoriteFoods((prev) => {
      const exists = prev.some((f) => f.id === food.id);
      const next = exists ? prev.filter((f) => f.id !== food.id) : [food, ...prev];
      syncUserFavoritesToFirestore(favoriteHotels, next);
      return next;
    });
  };

  const isFavoriteFood = (foodId: string) => favoriteFoods.some((f) => f.id === foodId);

  const saveHotelToTrip = async (hotel: HotelItem, tripId?: string) => {
    const targetTrip =
      (tripId ? savedItineraries.find((t) => t.id === tripId) || (currentItinerary?.id === tripId ? currentItinerary : null) : null) ||
      currentItinerary ||
      savedItineraries[0];
    if (!targetTrip) return;

    const existing = targetTrip.savedHotels || [];
    if (existing.some((h) => h.id === hotel.id)) return;
    const updatedTrip: Itinerary = {
      ...targetTrip,
      savedHotels: [hotel, ...existing]
    };
    if (currentItinerary?.id === updatedTrip.id) setCurrentItinerary(updatedTrip);
    await saveItinerary(updatedTrip);
  };

  const removeHotelFromTrip = async (hotelId: string, tripId?: string) => {
    const targetTrip =
      (tripId ? savedItineraries.find((t) => t.id === tripId) || (currentItinerary?.id === tripId ? currentItinerary : null) : null) ||
      currentItinerary ||
      savedItineraries[0];
    if (!targetTrip) return;

    const updatedTrip: Itinerary = {
      ...targetTrip,
      savedHotels: (targetTrip.savedHotels || []).filter((h) => h.id !== hotelId)
    };
    if (currentItinerary?.id === updatedTrip.id) setCurrentItinerary(updatedTrip);
    await saveItinerary(updatedTrip);
  };

  const saveFoodToTrip = async (food: FoodItem, tripId?: string) => {
    const targetTrip =
      (tripId ? savedItineraries.find((t) => t.id === tripId) || (currentItinerary?.id === tripId ? currentItinerary : null) : null) ||
      currentItinerary ||
      savedItineraries[0];
    if (!targetTrip) return;

    const existing = targetTrip.savedRestaurants || [];
    if (existing.some((f) => f.id === food.id)) return;
    const updatedTrip: Itinerary = {
      ...targetTrip,
      savedRestaurants: [food, ...existing]
    };
    if (currentItinerary?.id === updatedTrip.id) setCurrentItinerary(updatedTrip);
    await saveItinerary(updatedTrip);
  };

  const removeFoodFromTrip = async (foodId: string, tripId?: string) => {
    const targetTrip =
      (tripId ? savedItineraries.find((t) => t.id === tripId) || (currentItinerary?.id === tripId ? currentItinerary : null) : null) ||
      currentItinerary ||
      savedItineraries[0];
    if (!targetTrip) return;

    const updatedTrip: Itinerary = {
      ...targetTrip,
      savedRestaurants: (targetTrip.savedRestaurants || []).filter((f) => f.id !== foodId)
    };
    if (currentItinerary?.id === updatedTrip.id) setCurrentItinerary(updatedTrip);
    await saveItinerary(updatedTrip);
  };

  const addExperience = async (exp: TravellerExperience) => {
    setExperiences((prev) => [exp, ...prev]);
    if (hasVerifiedFirebaseAuth(user?.uid) && db && auth?.currentUser) {
      try {
        await setDoc(doc(db, 'experiences', exp.id), {
          ...JSON.parse(JSON.stringify(exp)),
          userId: auth.currentUser.uid,
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        console.warn('Could not persist experience to Firestore:', err);
      }
    }
  };

  return (
    <TripContext.Provider
      value={{
        savedItineraries,
        currentItinerary,
        currentThreePlans,
        favorites,
        favoriteHotels,
        favoriteFoods,
        experiences,
        cloudSyncStatus,
        cloudSyncError,
        setCurrentItinerary,
        setCurrentThreePlans,
        selectPlan,
        saveItinerary,
        deleteItinerary,
        toggleFavorite,
        isFavorite,
        toggleFavoriteHotel,
        isFavoriteHotel,
        toggleFavoriteFood,
        isFavoriteFood,
        saveHotelToTrip,
        removeHotelFromTrip,
        saveFoodToTrip,
        removeFoodFromTrip,
        addExperience
      }}
    >
      {children}
    </TripContext.Provider>
  );
};

export const useTrips = () => {
  const context = useContext(TripContext);
  if (!context) throw new Error('useTrips must be used within TripProvider');
  return context;
};
