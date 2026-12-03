
import { collection, onSnapshot, doc, updateDoc, setDoc, deleteDoc, getDocs, query, where, limit } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Product } from '../types';
import { MOCK_PRODUCTS } from '../constants';
import { supabase } from '../supabase';

/**
 * Real-time Product Service
 * Handles Firestore or Supabase synchronization for products and inventory.
 */

const PRODUCT_CACHE_KEY = 'stx_products_cache_v1';
const PRODUCT_CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

/**
 * Synchronously reads cached storefront products from localStorage for instant
 * sub-50ms hydration on mobile & in-app browsers while Firestore syncs in background.
 */
export const getCachedProducts = (): Product[] | null => {
  try {
    const raw = localStorage.getItem(PRODUCT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { timestamp?: number; products?: Product[] };
    if (!Array.isArray(parsed.products) || parsed.products.length === 0) return null;
    if (parsed.timestamp && Date.now() - parsed.timestamp > PRODUCT_CACHE_TTL_MS) {
      return null;
    }
    return parsed.products;
  } catch {
    return null;
  }
};

export const saveCachedProducts = (products: Product[]): void => {
  try {
    if (!products || products.length === 0) return;
    // Strip massive inline base64 images if any exceed safe localStorage size
    const compact = products.slice(0, 60).map((p) => ({
      ...p,
      images: (p.images || []).map((img) =>
        typeof img === 'string' && img.startsWith('data:') && img.length > 40000
          ? 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&q=80&w=800&fm=webp'
          : img
      ),
    }));
    localStorage.setItem(
      PRODUCT_CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), products: compact })
    );
  } catch {
    // Ignore storage quota errors in restricted WebViews
  }
};

export const subscribeToProducts = (
  callback: (products: Product[]) => void,
  isAdmin: boolean = false,
  onError?: (error: Error) => void
) => {
  const useSQL = !!supabase;

  if (useSQL) {
    fetchProductsSupabase(isAdmin)
      .then((list) => {
        if (!isAdmin && list.length > 0) saveCachedProducts(list);
        callback(list);
      })
      .catch((err) => onError?.(err));
    
    const channel = supabase
      .channel('public:products')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, async () => {
        const updatedProducts = await fetchProductsSupabase(isAdmin);
        if (!isAdmin && updatedProducts.length > 0) saveCachedProducts(updatedProducts);
        callback(updatedProducts);
      })
      .subscribe();
      
    return () => {
      supabase.removeChannel(channel);
    };
  }

  // Firestore real-time listener (uses IndexedDB persistentLocalCache when available)
  const q = isAdmin 
    ? query(collection(db, 'products'))
    : query(collection(db, 'products'), where('status', '==', 'Published'), limit(30));
  
  let isSeeding = false;
  return onSnapshot(q, (snapshot) => {
    if (snapshot.empty) {
      if (isAdmin && !isSeeding && auth.currentUser) {
        isSeeding = true;
        seedProductsIfEmpty(true).catch(() => {});
      }
      callback([]);
      return;
    }
    
    const products: Product[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as any;
      const images = (data.images && Array.isArray(data.images) && data.images.length > 0 && data.images[0])
        ? data.images
        : ['https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&q=80&w=800&fm=webp'];
      products.push({ id: docSnap.id, ...data, images } as Product);
    });
    
    if (!isAdmin && products.length > 0) {
      saveCachedProducts(products);
    }
    callback(products);
  }, (error) => {
    console.error("Firestore Product Sync Error:", error);
    onError?.(error);
  });
};

export const fetchProductsOnce = async (isAdmin: boolean = false): Promise<Product[]> => {
  if (supabase) {
    return fetchProductsSupabase(isAdmin);
  }
  const q = isAdmin
    ? query(collection(db, 'products'))
    : query(collection(db, 'products'), where('status', '==', 'Published'), limit(30));
  const snapshot = await getDocs(q);
  const products: Product[] = [];
  snapshot.forEach((docSnap) => {
    const data = docSnap.data() as any;
    const images =
      data.images && Array.isArray(data.images) && data.images.length > 0 && data.images[0]
        ? data.images
        : ['https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&q=80&w=800&fm=webp'];
    products.push({ id: docSnap.id, ...data, images } as Product);
  });
  return products;
};

const fetchProductsSupabase = async (isAdmin: boolean = false) => {
  if (!supabase) return [];
  
  let query = supabase.from('products').select('*');
  if (!isAdmin) {
    query = query.eq('status', 'Published');
  }
  
  const { data, error } = await query;
  if (error) {
    console.error('Supabase fetch error:', error);
    return [];
  }
  
  return data.map((p: any) => ({
    ...p,
    id: p.id,
    price: Number(p.base_price),
    stock: p.stock_level,
    images: p.images || [],
    sizes: p.size ? [p.size] : ['M'],
    colors: p.color ? [p.color] : ['Black'],
    category: p.category || 'T-Shirts',
    status: p.status || 'Published'
  })) as Product[];
};

export const updateProductStock = async (productId: string, newStock: number) => {
  if (supabase) {
    const { error } = await supabase
      .from('products')
      .update({ stock_level: newStock, updated_at: new Date().toISOString() })
      .eq('id', productId);
    if (error) throw error;
    return;
  }

  try {
    const productRef = doc(db, 'products', productId);
    await setDoc(productRef, {
      stock: newStock,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    console.error("Error updating product stock:", error);
    throw error;
  }
};

export const updateProductPrice = async (productId: string, newPrice: number) => {
  try {
    const productRef = doc(db, 'products', productId);
    await setDoc(productRef, {
      price: newPrice,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    console.error("Error updating product price:", error);
    throw error;
  }
};

export const saveProductToFirestore = async (product: Product) => {
  try {
    const productRef = doc(db, 'products', product.id);
    const now = new Date().toISOString();
    await setDoc(productRef, {
      ...product,
      createdAt: product.createdAt || now,
      updatedAt: now
    }, { merge: true });
  } catch (error) {
    console.error("Error saving product to Firestore:", error);
    throw error;
  }
};

export const deleteProductFromFirestore = async (productId: string) => {
  try {
    const productRef = doc(db, 'products', productId);
    await deleteDoc(productRef);
  } catch (error) {
    console.error("Error deleting product:", error);
    throw error;
  }
};

export const toggleProductStatusFirestore = async (productId: string, nextStatus: 'Published' | 'Draft') => {
  try {
    const productRef = doc(db, 'products', productId);
    await setDoc(productRef, { status: nextStatus, updatedAt: new Date().toISOString() }, { merge: true });
  } catch (error) {
    console.error("Error toggling product status:", error);
    throw error;
  }
};

export const updateProductsBulk = async (productIds: string[], updates: Partial<Product>) => {
  // Firestore doesn't have a bulk update by query in the client SDK like SQL.
  // We should use a writeBatch for atomicity and efficiency.
  try {
    const { writeBatch } = await import('firebase/firestore');
    const batch = writeBatch(db);
    
    productIds.forEach(id => {
      const ref = doc(db, 'products', id);
      batch.update(ref, {
        ...updates,
        updatedAt: new Date().toISOString()
      });
    });
    
    await batch.commit();
  } catch (error) {
    console.error("Bulk update failed:", error);
    throw error;
  }
};

export const seedProductsIfEmpty = async (isAdmin: boolean = false) => {
  // Firestore rules strictly require an authenticated admin to create products
  if (!isAdmin || !auth.currentUser) {
    return;
  }
  try {
    const querySnapshot = await getDocs(query(collection(db, 'products')));
    if (querySnapshot.empty) {
      for (const product of MOCK_PRODUCTS) {
        await setDoc(doc(db, 'products', product.id), product);
      }
    }
  } catch (error: any) {
    if (error?.code === 'permission-denied') {
      return;
    }
    console.error("Error seeding products:", error);
  }
};
