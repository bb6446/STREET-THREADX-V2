import { GpsPoint, GpsRouteWaypoint, LiveGpsTelemetry } from '../types';
import { detectCarrier } from './carrierTracking';

interface WaypointSeed {
  id: string;
  name: string;
  hub: string;
  corridor: string;
  district: string;
  latitude: number;
  longitude: number;
}

interface MockGpsSession {
  orderId: string;
  progressRatio: number; // 0.0 -> 1.0
  lastTickMs: number;
  waypoints: WaypointSeed[];
  breadcrumbs: GpsPoint[];
}

const gpsSessions = new Map<string, MockGpsSession>();

const COURIER_FLEET = [
  { name: 'Kazi Tanvir Hasan', phone: '+880 1712-449821', vehicle: 'STF-VAN-DH-892' },
  { name: 'Rafiqul Islam', phone: '+880 1823-991204', vehicle: 'PTH-MOTO-GA-342' },
  { name: 'Mehedi Hasan Babu', phone: '+880 1911-382910', vehicle: 'RDX-EV-DH-102' },
  { name: 'Shahadat Hossain', phone: '+880 1620-551029', vehicle: 'STF-VAN-DH-441' },
  { name: 'Arman Ahmed', phone: '+880 1733-882911', vehicle: 'DHL-VAN-EX-009' }
];

function buildRouteWaypoints(shippingAddress: string = 'Dhaka, Bangladesh'): WaypointSeed[] {
  const addr = shippingAddress.toLowerCase();

  const originHub: WaypointSeed = {
    id: 'WP-1',
    name: 'Tejgaon Central Hub',
    hub: 'StreetThreadX Fulfillment Depot',
    corridor: 'Tejgaon Link Road',
    district: 'Dhaka',
    latitude: 23.7597,
    longitude: 90.3925
  };

  if (addr.includes('uttara') || addr.includes('airport') || addr.includes('gazipur')) {
    return [
      originHub,
      {
        id: 'WP-2',
        name: 'Mohakhali Flyover',
        hub: 'Central North Arterial',
        corridor: 'Bir Uttam Ziaur Rahman Rd',
        district: 'Dhaka',
        latitude: 23.7778,
        longitude: 90.3982
      },
      {
        id: 'WP-3',
        name: 'Kuril Biswa Road',
        hub: 'Airport Express Sorting Gate',
        corridor: 'Dhaka-Mymensingh Hwy',
        district: 'Dhaka',
        latitude: 23.8221,
        longitude: 90.4218
      },
      {
        id: 'WP-4',
        name: 'Uttara Sector 7 Hub',
        hub: 'North Metro Distribution Center',
        corridor: 'Jashimuddin Ave',
        district: 'Dhaka North',
        latitude: 23.8682,
        longitude: 90.3991
      },
      {
        id: 'WP-5',
        name: 'Destination Drop Zone',
        hub: shippingAddress.slice(0, 42) || 'Uttara Drop Point',
        corridor: 'Sector 11 Residential Rd',
        district: 'Uttara, Dhaka',
        latitude: 23.8759,
        longitude: 90.3795
      }
    ];
  }

  if (addr.includes('dhanmondi') || addr.includes('mohammadpur') || addr.includes('mirpur')) {
    return [
      originHub,
      {
        id: 'WP-2',
        name: 'Farmgate Overpass',
        hub: 'West Metro Transit Link',
        corridor: 'Kazi Nazrul Islam Ave',
        district: 'Dhaka',
        latitude: 23.7561,
        longitude: 90.3872
      },
      {
        id: 'WP-3',
        name: 'Asad Gate Corridor',
        hub: 'West Sorting Relay',
        corridor: 'Mirpur Road',
        district: 'Dhaka',
        latitude: 23.7604,
        longitude: 90.3728
      },
      {
        id: 'WP-4',
        name: addr.includes('mirpur') ? 'Mirpur 10 Hub' : 'Dhanmondi 27 Hub',
        hub: 'Last-Mile Dispatch Station',
        corridor: addr.includes('mirpur') ? 'Begum Rokeya Sarani' : 'Satmasjid Road',
        district: addr.includes('mirpur') ? 'Mirpur, Dhaka' : 'Dhanmondi, Dhaka',
        latitude: addr.includes('mirpur') ? 23.8069 : 23.7518,
        longitude: addr.includes('mirpur') ? 90.3687 : 90.3702
      },
      {
        id: 'WP-5',
        name: 'Destination Drop Zone',
        hub: shippingAddress.slice(0, 42) || 'Recipient Address',
        corridor: addr.includes('mirpur') ? 'Mirpur DOHS Avenue' : 'Dhanmondi Road 9A',
        district: addr.includes('mirpur') ? 'Mirpur, Dhaka' : 'Dhanmondi, Dhaka',
        latitude: addr.includes('mirpur') ? 23.8223 : 23.7461,
        longitude: addr.includes('mirpur') ? 90.3654 : 90.3742
      }
    ];
  }

  if (addr.includes('chittagong') || addr.includes('chattogram')) {
    return [
      originHub,
      {
        id: 'WP-2',
        name: 'Jatrabari Express Gate',
        hub: 'South-East Highway Departure',
        corridor: 'Dhaka-Chattogram Hwy (N1)',
        district: 'Dhaka',
        latitude: 23.7104,
        longitude: 90.4349
      },
      {
        id: 'WP-3',
        name: 'Cumilla Transit Hub',
        hub: 'Regional Linehaul Relay',
        corridor: 'N1 Arterial Corridor',
        district: 'Cumilla',
        latitude: 23.4607,
        longitude: 91.1809
      },
      {
        id: 'WP-4',
        name: 'Feni Bypass Checkpoint',
        hub: 'Coastal Corridor Scanner',
        corridor: 'Chattogram Express Link',
        district: 'Feni',
        latitude: 23.0159,
        longitude: 91.3976
      },
      {
        id: 'WP-5',
        name: 'Chattogram Drop Hub',
        hub: shippingAddress.slice(0, 42) || 'Chattogram City Terminal',
        corridor: 'CDA Avenue, GEC Circle',
        district: 'Chattogram',
        latitude: 22.3569,
        longitude: 91.8215
      }
    ];
  }

  // Default Gulshan / Banani / Central Dhaka corridor
  return [
    originHub,
    {
      id: 'WP-2',
      name: 'Hatirjheel Link',
      hub: 'Central Express Relay',
      corridor: 'Police Plaza Concord Rd',
      district: 'Dhaka',
      latitude: 23.7695,
      longitude: 90.4024
    },
    {
      id: 'WP-3',
      name: 'Gulshan 1 Circle',
      hub: 'Metro Core Hub',
      corridor: 'Gulshan Avenue',
      district: 'Dhaka',
      latitude: 23.7808,
      longitude: 90.4161
    },
    {
      id: 'WP-4',
      name: 'Banani Road 11',
      hub: 'Last-Mile Courier Van Relay',
      corridor: 'Kamal Ataturk Ave',
      district: 'Banani, Dhaka',
      latitude: 23.7937,
      longitude: 90.4066
    },
    {
      id: 'WP-5',
      name: 'Destination Drop Zone',
      hub: shippingAddress.slice(0, 42) || 'Gulshan 2 Recipient Zone',
      corridor: 'Road 71 Drop Coordinate',
      district: 'Gulshan, Dhaka',
      latitude: 23.8021,
      longitude: 90.4148
    }
  ];
}

function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calculateBearingDegrees(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  const θ = Math.atan2(y, x);
  return Math.round(((θ * 180) / Math.PI + 360) % 360);
}

function bearingToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function computeTotalRouteKm(waypoints: WaypointSeed[]): number {
  let sum = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    sum += haversineDistanceKm(
      waypoints[i].latitude,
      waypoints[i].longitude,
      waypoints[i + 1].latitude,
      waypoints[i + 1].longitude
    );
  }
  return Math.max(2.5, Number((sum * 1.28).toFixed(1))); // ~1.28x road-curviness factor
}

function getInitialProgressForStatus(status: string, orderId: string): number {
  const s = (status || 'PENDING').toUpperCase();
  if (s === 'DELIVERED') return 1;
  if (s === 'CANCELLED') return 0;
  const hashOffset = (Math.abs(orderId.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % 18) / 100;
  if (s === 'SHIPPED' || s === 'DISPATCHED') return 0.56 + hashOffset;
  if (s === 'PACKED' || s === 'PACKAGED') return 0.34 + hashOffset * 0.5;
  if (s === 'PROCESSING') return 0.16 + hashOffset * 0.4;
  return 0.08 + hashOffset * 0.3;
}

export function getOrAdvanceMockGpsTelemetry(params: {
  orderId: string;
  status?: string;
  shippingAddress?: string;
  trackingNumber?: string;
  carrierProvider?: string;
  advanceStep?: boolean;
  reset?: boolean;
}): LiveGpsTelemetry {
  const {
    orderId,
    status = 'SHIPPED',
    shippingAddress = 'Dhaka, Bangladesh',
    trackingNumber: rawTracking,
    carrierProvider,
    advanceStep = false,
    reset = false
  } = params;

  const normalizedStatus = (status || 'PENDING').toUpperCase();
  const carrier = detectCarrier(carrierProvider, rawTracking);
  const trackingNumber =
    rawTracking ||
    `${carrier.code}-${orderId.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase()}-GPS`;

  const courierIdx =
    Math.abs(orderId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)) %
    COURIER_FLEET.length;
  const courier = COURIER_FLEET[courierIdx];

  const nowMs = Date.now();
  let session = gpsSessions.get(orderId);

  if (!session || reset) {
    const waypoints = buildRouteWaypoints(shippingAddress);
    session = {
      orderId,
      progressRatio: getInitialProgressForStatus(normalizedStatus, orderId),
      lastTickMs: nowMs,
      waypoints,
      breadcrumbs: []
    };
    gpsSessions.set(orderId, session);
  }

  const isDelivered = normalizedStatus === 'DELIVERED';
  const isCancelled = normalizedStatus === 'CANCELLED';
  const isActiveShipment = !isDelivered && !isCancelled;

  // Advance GPS position along route for active shipments
  if (isDelivered) {
    session.progressRatio = 1;
  } else if (isCancelled) {
    session.progressRatio = 0;
  } else {
    const elapsedSec = Math.max(0, (nowMs - session.lastTickMs) / 1000);
    // Steady movement (~0.018 per 3s poll or immediate bump on manual advance)
    const timeDeltaRatio = Math.min(0.045, elapsedSec * 0.006);
    const stepDelta = advanceStep ? 0.045 : Math.max(0.012, timeDeltaRatio);
    session.progressRatio += stepDelta;
    // Keep active shipments smoothly patrolling final approach if still in transit
    if (session.progressRatio > 0.96) {
      session.progressRatio = getInitialProgressForStatus(normalizedStatus, orderId);
      session.breadcrumbs = [];
    }
  }
  session.lastTickMs = nowMs;

  const waypoints = session.waypoints;
  const segmentCount = waypoints.length - 1;
  const scaled = Math.min(segmentCount, Math.max(0, session.progressRatio * segmentCount));
  const segIndex = Math.min(segmentCount - 1, Math.floor(scaled));
  const localT = scaled - segIndex;

  const segStart = waypoints[segIndex];
  const segEnd = waypoints[segIndex + 1];

  // Slight natural GPS road jitter for active vehicles
  const jitterLat = isActiveShipment ? (Math.sin(nowMs / 1700) * 0.00035) : 0;
  const jitterLng = isActiveShipment ? (Math.cos(nowMs / 2100) * 0.00035) : 0;

  const latitude = Number(
    (segStart.latitude + (segEnd.latitude - segStart.latitude) * localT + jitterLat).toFixed(6)
  );
  const longitude = Number(
    (segStart.longitude + (segEnd.longitude - segStart.longitude) * localT + jitterLng).toFixed(6)
  );

  const headingDegrees = isActiveShipment
    ? calculateBearingDegrees(segStart.latitude, segStart.longitude, segEnd.latitude, segEnd.longitude)
    : 0;
  const headingCardinal = isActiveShipment ? bearingToCardinal(headingDegrees) : 'STOP';

  const totalDistanceKm = computeTotalRouteKm(waypoints);
  const progressPercent = Math.round(session.progressRatio * 100);
  const distanceCoveredKm = Number(((totalDistanceKm * progressPercent) / 100).toFixed(1));
  const distanceRemainingKm = Math.max(0, Number((totalDistanceKm - distanceCoveredKm).toFixed(1)));

  const speedKmh = !isActiveShipment
    ? 0
    : Math.round(28 + Math.abs(Math.sin(nowMs / 3500)) * 24);

  const etaMinutes = !isActiveShipment
    ? 0
    : Math.max(3, Math.round((distanceRemainingKm / Math.max(24, speedKmh)) * 60 + 4));

  const etaFormatted = isDelivered
    ? 'Delivered'
    : isCancelled
      ? 'Cancelled'
      : etaMinutes >= 60
        ? `${Math.floor(etaMinutes / 60)}h ${etaMinutes % 60}m`
        : `${etaMinutes} mins`;

  let shipmentPhase: LiveGpsTelemetry['shipmentPhase'] = 'IN_TRANSIT';
  if (isDelivered) shipmentPhase = 'DELIVERED';
  else if (isCancelled) shipmentPhase = 'CANCELLED';
  else if (progressPercent >= 78) shipmentPhase = 'OUT_FOR_DELIVERY';
  else if (progressPercent >= 42) shipmentPhase = 'IN_TRANSIT';
  else if (progressPercent >= 20) shipmentPhase = 'PICKED_UP';
  else shipmentPhase = 'PREPARING_DISPATCH';

  const currentWaypoint = localT >= 0.5 ? segEnd : segStart;
  const nowDate = new Date(nowMs);
  const lastPingDisplay = nowDate.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  // Push GPS breadcrumb (avoid duplicating exact stationary coordinate)
  const topCrumb = session.breadcrumbs[0];
  if (
    !topCrumb ||
    Math.abs(topCrumb.latitude - latitude) > 0.0001 ||
    Math.abs(topCrumb.longitude - longitude) > 0.0001
  ) {
    session.breadcrumbs.unshift({
      latitude,
      longitude,
      timestamp: lastPingDisplay,
      speedKmh,
      streetCorridor: currentWaypoint.corridor
    });
    if (session.breadcrumbs.length > 8) {
      session.breadcrumbs = session.breadcrumbs.slice(0, 8);
    }
  }

  const routeWaypoints: GpsRouteWaypoint[] = waypoints.map((wp, idx) => {
    const wpRatio = idx / segmentCount;
    const reached = session!.progressRatio >= wpRatio - 0.02;
    const remRatio = Math.max(0, wpRatio - session!.progressRatio);
    return {
      id: wp.id,
      name: wp.name,
      hub: wp.hub,
      latitude: wp.latitude,
      longitude: wp.longitude,
      reached,
      etaOffsetMinutes: Math.round(remRatio * (totalDistanceKm / 30) * 60)
    };
  });

  return {
    orderId,
    trackingNumber,
    carrierName: carrier.name,
    carrierCode: carrier.code,
    vehicleId: courier.vehicle,
    courierName: courier.name,
    courierPhone: courier.phone,
    shipmentPhase,
    isActiveShipment,
    latitude,
    longitude,
    speedKmh,
    headingDegrees,
    headingCardinal,
    accuracyMeters: Number((3.4 + Math.abs(Math.sin(nowMs / 4000)) * 2.1).toFixed(1)),
    altitudeMeters: 34,
    streetCorridor: currentWaypoint.corridor,
    district: currentWaypoint.district,
    nearestHub: currentWaypoint.hub,
    origin: waypoints[0].hub,
    destination: shippingAddress,
    progressPercent,
    totalDistanceKm,
    distanceCoveredKm,
    distanceRemainingKm,
    etaMinutes,
    etaFormatted,
    signalStrength: 'EXCELLENT',
    lastPingIso: nowDate.toISOString(),
    lastPingDisplay,
    nextUpdateInSeconds: isActiveShipment ? 3 : 0,
    routeWaypoints,
    recentBreadcrumbs: [...session.breadcrumbs],
    apiLatencyMs: Math.round(24 + Math.random() * 28),
    source: 'MOCK_GPS_API'
  };
}
