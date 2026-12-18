
import { useState } from "react";
import "./App.css";


type FoodItem = {
  id: number;
  name: string;
  donor: string;
  quantity: number;
  location: string;
  time: string;
  status: string;
  category: string;
  preparedAt?: string;
  expiryAt?: string;
  safetyNotes?: string;
};
type NGORequest = {
  id: number;
  ngo: string;
  contact: string;
  location: string;
  food: string;
  meals: number;
  date: string;
  status: "Pending" | "Approved" | "Rejected";
};
type Volunteer = {
  id: number;
  name: string;
  phone: string;
  location: string;
  availability: string;
  status: string;
  assignedPickup: string;
};

const initialVolunteers: Volunteer[] = [
  {
    id: 1,
    name: "Amit Sharma",
    phone: "9876543210",
    location: "Hadapsar, Pune",
    availability: "Available",
    status: "Active",
    assignedPickup: "Fresh Vegetable Meals"
  },
  {
    id: 2,
    name: "Priya Patil",
    phone: "9876543211",
    location: "Kharadi, Pune",
    availability: "Busy",
    status: "Active",
    assignedPickup: "Veg Biryani"
  },
  {
    id: 3,
    name: "Rahul Joshi",
    phone: "9876543212",
    location: "Viman Nagar, Pune",
    availability: "Available",
    status: "Active",
    assignedPickup: "Not Assigned"
  },
  {
    id: 4,
    name: "Sneha Kulkarni",
    phone: "9876543213",
    location: "Mundhwa, Pune",
    availability: "Unavailable",
    status: "Inactive",
    assignedPickup: "Not Assigned"
  }
];

type FoodTracking = {
  id: number;
  food: string;
  donor: string;
  ngo: string;
  volunteer: string;
  pickupLocation: string;
  deliveryLocation: string;
  meals: number;
  status: "Pending" | "Picked Up" | "In Transit" | "Delivered";
};

const initialFoodTracking: FoodTracking[] = [
  {
    id: 1,
    food: "Fresh Vegetable Meals",
    donor: "Royal Celebration Hall",
    ngo: "Helping Hands Foundation",
    volunteer: "Amit Sharma",
    pickupLocation: "Koregaon Park, Pune",
    deliveryLocation: "Hadapsar, Pune",
    meals: 120,
    status: "Pending"
  },
  {
    id: 2,
    food: "Veg Biryani & Raita",
    donor: "Spice Garden Restaurant",
    ngo: "Hope for All Trust",
    volunteer: "Priya Patil",
    pickupLocation: "Viman Nagar, Pune",
    deliveryLocation: "Kharadi, Pune",
    meals: 85,
    status: "In Transit"
  },
  {
    id: 3,
    food: "Fresh Bread & Bakery",
    donor: "Daily Bread Bakery",
    ngo: "Care & Share NGO",
    volunteer: "Rahul Joshi",
    pickupLocation: "Hadapsar, Pune",
    deliveryLocation: "Mundhwa, Pune",
    meals: 45,
    status: "Delivered"
  },
  {
    id: 4,
    food: "Fresh Meals",
    donor: "Royal Celebration Hall",
    ngo: "Anand Seva Foundation",
    volunteer: "Sneha Kulkarni",
    pickupLocation: "Mundhwa, Pune",
    deliveryLocation: "Hadapsar, Pune",
    meals: 40,
    status: "Picked Up"
  }
];


const initialNGORequests: NGORequest[] = [
  {
    id: 1,
    ngo: "Helping Hands Foundation",
    contact: "Priya Sharma",
    location: "Hadapsar, Pune",
    food: "Vegetable Meals",
    meals: 50,
    date: "17 Dec 2026",
    status: "Pending",
  },
  {
    id: 2,
    ngo: "Hope for All Trust",
    contact: "Rahul Patil",
    location: "Kharadi, Pune",
    food: "Veg Biryani",
    meals: 35,
    date: "17 Dec 2026",
    status: "Pending",
  },
  {
    id: 3,
    ngo: "Care & Share NGO",
    contact: "Sneha Joshi",
    location: "Viman Nagar, Pune",
    food: "Bakery Items",
    meals: 25,
    date: "16 Dec 2026",
    status: "Approved",
  },
  {
    id: 4,
    ngo: "Anand Seva Foundation",
    contact: "Amit Kulkarni",
    location: "Mundhwa, Pune",
    food: "Fresh Meals",
    meals: 40,
    date: "16 Dec 2026",
    status: "Rejected",
  },
];


const foodItems: FoodItem[] = [
  {
    id: 1,
    name: "Fresh Vegetable Meals",
    donor: "Royal Celebration Hall",
    quantity: 120,
    location: "Koregaon Park, Pune",
    time: "2 hours left",
    status: "Available",
    category: "Meals",
  },
  {
    id: 2,
    name: "Veg Biryani & Raita",
    donor: "Spice Garden Restaurant",
    quantity: 85,
    location: "Viman Nagar, Pune",
    time: "3 hours left",
    status: "Available",
    category: "Meals",
  },
  {
    id: 3,
    name: "Fresh Bread & Bakery",
    donor: "Daily Bread Bakery",
    quantity: 45,
    location: "Hadapsar, Pune",
    time: "1 hour left",
    status: "Urgent",
    category: "Bakery",
  },
];

function App() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [showNotifications, setShowNotifications] = useState(false);

const [notifications, setNotifications] = useState([
  {
    id: 1,
    title: "New Food Donation",
    message: "Royal Celebration Hall added 120 meals.",
    time: "15 minutes ago",
    read: false,
  },
  {
    id: 2,
    title: "New NGO Request",
    message: "Helping Hands Foundation requested food.",
    time: "30 minutes ago",
    read: false,
  },
  {
    id: 3,
    title: "Food Delivered",
    message: "A food pickup has been delivered successfully.",
    time: "1 hour ago",
    read: true,
  },
]);

const unreadCount = notifications.filter(
  (notification) => !notification.read
).length;

const markAllAsRead = () => {
  setNotifications((previous) =>
    previous.map((notification) => ({
      ...notification,
      read: true,
    }))
  );
};
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [ngoRequests, setNgoRequests] =
  useState<NGORequest[]>(initialNGORequests);

  const [ngoSearch, setNgoSearch] = useState("");
  const [ngoFilter, setNgoFilter] = useState("All");

  const updateNGOStatus = (
    id: number,
    status: NGORequest["status"]
  ) => {
    setNgoRequests((previous) =>
      previous.map((request) =>
        request.id === id ? { ...request, status } : request
      )
    );
  };

const filteredNGORequests = ngoRequests.filter((request) => {
  const searchText = ngoSearch.toLowerCase();

  const matchesSearch =
    request.ngo.toLowerCase().includes(searchText) ||
    request.location.toLowerCase().includes(searchText) ||
    request.food.toLowerCase().includes(searchText);

  const matchesFilter =
    ngoFilter === "All" || request.status === ngoFilter;

  return matchesSearch && matchesFilter;
});

const [volunteers, setVolunteers] =
  useState<Volunteer[]>(initialVolunteers);

const [volunteerSearch, setVolunteerSearch] = useState("");

const [volunteerFilter, setVolunteerFilter] = useState("All");

const filteredVolunteers = volunteers.filter((volunteer) => {
  const matchesSearch =
    volunteer.name.toLowerCase().includes(volunteerSearch.toLowerCase()) ||
    volunteer.location.toLowerCase().includes(volunteerSearch.toLowerCase());

  const matchesFilter =
    volunteerFilter === "All" ||
    volunteer.availability === volunteerFilter;

  return matchesSearch && matchesFilter;
});

const updateVolunteerAvailability = (
  id: number,
  availability: string
) => {
  setVolunteers((previous) =>
    previous.map((volunteer) =>
      volunteer.id === id
        ? { ...volunteer, availability }
        : volunteer
    )
  );
};
const [foodTracking, setFoodTracking] =
  useState<FoodTracking[]>(initialFoodTracking);


  
const [trackingSearch, setTrackingSearch] = useState("");

const [trackingFilter, setTrackingFilter] = useState("All");

const filteredTracking = foodTracking.filter((item) => {
  const searchText = trackingSearch.toLowerCase();

  const matchesSearch =
    item.food.toLowerCase().includes(searchText) ||
    item.donor.toLowerCase().includes(searchText) ||
    item.ngo.toLowerCase().includes(searchText) ||
    item.volunteer.toLowerCase().includes(searchText);

  const matchesFilter =
    trackingFilter === "All" || item.status === trackingFilter;

  return matchesSearch && matchesFilter;
});

const updateTrackingStatus = (
  id: number,
  status: FoodTracking["status"]
) => {
  setFoodTracking((previous) =>
    previous.map((item) =>
      item.id === id ? { ...item, status } : item
    )
  );
};

const totalPickups = foodTracking.length;

const awaitingPickup = foodTracking.filter(
  (item) => item.status === "Pending"
).length;

const inTransit = foodTracking.filter(
  (item) => item.status === "In Transit"
).length;

const delivered = foodTracking.filter(
  (item) => item.status === "Delivered"
).length;

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [selectedDonation, setSelectedDonation] = useState<FoodItem | null>(null);

  

const handleAddDonation = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    // Your existing donation code continues below...

  const now = new Date();
  const prepared = new Date(formData.preparedAt);
  const expiry = new Date(formData.expiryAt);

  if (prepared > now) {
    setFormError("Preparation time cannot be in the future.");
    return;
  }

  if (expiry <= now) {
    setFormError("Expiry time must be later than the current time.");
    return;
  }

  if (expiry <= prepared) {
    setFormError("Expiry time must be later than preparation time.");
    return;
  }

  const newDonation: FoodItem = {
    id: Date.now(),
    name: formData.name,
    donor: formData.donor,
    quantity: Number(formData.quantity),
    location: formData.location,
    time: "New listing",
    status: "Available",
    category: formData.category,
    preparedAt: formData.preparedAt,
    expiryAt: formData.expiryAt,
    safetyNotes: formData.safetyNotes,
  };

  setDonations((previous) => [newDonation, ...previous]);

  setNotifications((previous) => [
  {
    id: Date.now(),
    title: "New Food Donation",
    message: `${newDonation.donor} added ${newDonation.quantity} meals of ${newDonation.name}.`,
    time: "Just now",
    read: false,
  },
  ...previous,
]);

  setFormData({
    name: "",
    donor: "",
    quantity: "",
    location: "",
    category: "Meals",
    preparedAt: "",
    expiryAt: "",
    safetyNotes: "",
  });

  setShowAddForm(false);
};

  const [donations, setDonations] = useState<FoodItem[]>(foodItems);
  const [formError, setFormError] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    donor: "",
    quantity: "",
    location: "",
    category: "Meals",
    preparedAt: "",
    expiryAt: "",
    safetyNotes: "",
  });

  const filteredFood = donations.filter((food) => {
    const matchesSearch =
      food.name.toLowerCase().includes(search.toLowerCase()) ||
      food.donor.toLowerCase().includes(search.toLowerCase()) ||
      food.location.toLowerCase().includes(search.toLowerCase());

    const matchesFilter =
      filter === "All" || food.status === filter;

    return matchesSearch && matchesFilter;
  });
  // PREDICTION DASHBOARD CALCULATIONS

const totalDonatedMeals = donations.reduce(
  (total, item) => total + item.quantity,
  0
);

const totalRequestedMeals = ngoRequests.reduce(
  (total, request) => total + request.meals,
  0
);

const totalDeliveredMeals = foodTracking
  .filter((item) => item.status === "Delivered")
  .reduce((total, item) => total + item.meals, 0);

const totalPendingMeals = foodTracking
  .filter((item) => item.status !== "Delivered")
  .reduce((total, item) => total + item.meals, 0);

// Group NGO requests by food type
const foodDemand = ngoRequests.reduce<
  { food: string; meals: number }[]
>((result, request) => {
  const existing = result.find(
    (item) => item.food === request.food
  );

  if (existing) {
    existing.meals += request.meals;
  } else {
    result.push({
      food: request.food,
      meals: request.meals,
    });
  }

  return result;
}, []);

const sortedFoodDemand = [...foodDemand].sort(
  (a, b) => b.meals - a.meals
);

// Group donations by category
const categoryData = donations.reduce<
  { category: string; meals: number }[]
>((result, donation) => {
  const existing = result.find(
    (item) => item.category === donation.category
  );

  if (existing) {
    existing.meals += donation.quantity;
  } else {
    result.push({
      category: donation.category,
      meals: donation.quantity,
    });
  }

  return result;
}, []);

const highestDemandFood = sortedFoodDemand[0];
// DASHBOARD CALCULATIONS

const totalDonations = donations.length;

const totalMeals = totalDonatedMeals;

const totalNGOs = new Set(
  ngoRequests.map((item) => item.ngo)
).size;


const availableVolunteers = volunteers.filter(
  (item) => item.availability === "Available"
).length;

const totalDelivered = foodTracking.filter(
  (item) => item.status === "Delivered"
).length;

const pendingNGORequests = ngoRequests.filter(
  (item) => item.status === "Pending"
).length;

  const menuItems = [
    { name: "Dashboard", icon: "▦" },
    { name: "Food Donations", icon: "🍱" },
    { name: "NGO Requests", icon: "🤝" },
    { name: "Volunteers", icon: "🚚" },
    { name: "Food Tracking", icon: "📍" },
    { name: "Predictions", icon: "📊" },
  ];

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">♻</div>
          <div>
            <h2>Festive<span>Rescue</span></h2>
            <p>Food Rescue Platform</p>
          </div>
        </div>

        <div className="menu-label">MAIN MENU</div>

        <nav className="navigation">
          {menuItems.map((item) => (
            <button
              key={item.name}
              className={`nav-item ${
                activePage === item.name ? "active" : ""
              }`}
              onClick={() => {
              setActivePage(item.name);
              setShowNotifications(false);
            }}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <span>💚</span>
            <h3>Every meal matters!</h3>
            <p>Together, we can reduce food waste and feed more people.</p>
          </div>
          <div className="profile">
            <div className="avatar">A</div>
            <div>
              <strong>Admin User</strong>
              <small>Platform Administrator</small>
            </div>
            <div className="profile-menu-container">
  <button
    className="profile-dots"
    onClick={() => setShowProfileMenu(!showProfileMenu)}
  >
    •••
  </button>

  {showProfileMenu && (
    <div className="profile-dropdown">
      <button onClick={() => {
        alert("Admin Profile");
        setShowProfileMenu(false);
      }}>
        My Profile
      </button>

      <button onClick={() => {
        alert("Account Settings");
        setShowProfileMenu(false);
      }}>
        Account Settings
      </button>

      <button onClick={() => {
        alert("Logout functionality will be connected with AWS Cognito.");
        setShowProfileMenu(false);
      }}>
        Logout
      </button>
    </div>
  )}
</div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Pages / {activePage}</span>
            <h2>{activePage}</h2>
          </div>
          <div className="topbar-actions">
            <div className="notification-container">
  <button
    className="notification"
    onClick={() => setShowNotifications(!showNotifications)}
  >
    ♧
    {unreadCount > 0 && <span className="notification-dot"></span>}
  </button>

  {showNotifications && (
    <div className="notification-panel">
      <div className="notification-header">
        <strong>Notifications</strong>
        <button onClick={markAllAsRead}>Mark all as read</button>
      </div>

      {notifications.length === 0 ? (
        <p className="no-notifications">No notifications yet.</p>
      ) : (
        notifications.map((notification) => (
          <div
            key={notification.id}
            className={`notification-item ${
              notification.read ? "read" : "unread"
            }`}
          >
            <div>
              <strong>{notification.title}</strong>
              <p>{notification.message}</p>
              <small>{notification.time}</small>
            </div>
            {!notification.read && (
              <span className="unread-indicator"></span>
            )}
          </div>
        ))
      )}
    </div>
  )}
</div>
            <div className="top-avatar">A</div>
          </div>
        </header>

        {(activePage === "Dashboard" || activePage === "Food Donations") && (
  <section className="welcome-banner">
          <div>
            <span className="welcome-tag">
              {activePage === "Dashboard" ? "FOOD RESCUE DASHBOARD" : "FOOD DONATION MANAGEMENT"}
            </span>
            <h1>
              {activePage === "Dashboard" ? "Good afternoon, Admin! 👋" : "Manage Food Donations 🍱"}
            </h1>
            <p>
              {activePage === "Dashboard"
                ? "Here's what's happening with food donations and rescue activities today."
                : "Add surplus food, review available meals and manage donation details."}
            </p>
            <button
              className="primary-button"
              onClick={() => {
                if (activePage === "Dashboard") {
                  setActivePage("Food Donations");
                  setShowAddForm(false);
                } else {
                  setShowAddForm(true);
                }
              }}
            >
              {activePage === "Dashboard" ? "View Food Donations →" : "+ Add New Donation"}
            </button>
          </div>
          <div className="welcome-illustration">🥗</div>
        </section>)}


{activePage === "Food Donations" && showAddForm && (
  <section className="panel donation-form-panel">
    <div className="panel-heading">
      <div>
        <h2>Add New Food Donation</h2>
        <p>Enter surplus food details to make it available for rescue.</p>
      </div>
      <button
        className="text-button"
        type="button"
        onClick={() => setShowAddForm(false)}
      >
        ✕ Close
      </button>
    </div>

    <form onSubmit={handleAddDonation} className="donation-form">
      {formError && (
      <p className="form-error full-field">
        ⚠️ {formError}
      </p>
)}
      <label>
        Food Name *
        <input
          required
          value={formData.name}
          placeholder="Example: Vegetable Biryani"
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
        />
      </label>

      <label>
        Restaurant / Event Name *
        <input
          required
          value={formData.donor}
          placeholder="Enter donor name"
          onChange={(e) => setFormData({ ...formData, donor: e.target.value })}
        />
      </label>

      <label>
        Quantity (meals) *
        <input
          required
          type="number"
          min="1"
          value={formData.quantity}
          placeholder="Example: 100"
          onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
        />
      </label>

      <label>
        Food Category *
        <select
          value={formData.category}
          onChange={(e) => setFormData({ ...formData, category: e.target.value })}
        >
          <option>Meals</option>
          <option>Rice & Biryani</option>
          <option>Bakery</option>
          <option>Fruits</option>
          <option>Snacks</option>
          <option>Other</option>
        </select>
      </label>

      <label className="full-field">
        Pickup Location *
        <input
          required
          value={formData.location}
          placeholder="Area, city"
          onChange={(e) => setFormData({ ...formData, location: e.target.value })}
        />
      </label>

      <label>
        Preparation Date & Time *
        <input
          required
          type="datetime-local"
          value={formData.preparedAt}
          onChange={(e) => setFormData({ ...formData, preparedAt: e.target.value })}
          max={new Date().toISOString().slice(0, 16)}
        />
      </label>

      <label>
        Expiry / Safe Until *
        <input
          required
          type="datetime-local"
          value={formData.expiryAt}
          onChange={(e) => setFormData({ ...formData, expiryAt: e.target.value })}
          min={new Date().toISOString().slice(0, 16)}
        />
      </label>

      <label className="full-field">
        Food Safety Details *
        <textarea
          required
          value={formData.safetyNotes}
          placeholder="Mention storage conditions, ingredients or allergens, and handling details."
          onChange={(e) => setFormData({ ...formData, safetyNotes: e.target.value })}
        />
      </label>

      <div className="full-field form-actions">
        <button type="button" className="cancel-button" onClick={() => setShowAddForm(false)}>
          Cancel
        </button>
        <button type="submit" className="primary-button">
          Save Food Donation
        </button>
      </div>
    </form>
  </section>
)}


        {activePage === "Dashboard" && (
        <section className="stats-grid">
          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-icon green">🍱</span>
              <span className="stat-change">Live Data</span>
            </div>
            <p>Total Food Donations</p>
            <h2>{totalDonations}</h2>
            <small>Food listings received</small>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-icon purple">🤝</span>
              <span className="stat-change">+8.2%</span>
            </div>
            <p>Partner NGOs</p>
            <h2>{totalNGOs}</h2>
            <small>Registered organisations</small>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-icon orange">🍽️</span>
              <span className="stat-change">+18.4%</span>
            </div>
            <p>Meals Rescued</p>
            <h2>{totalMeals.toLocaleString("en-IN")}</h2>
            <small>Meals saved from waste</small>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-icon blue">🚚</span>
              <span className="stat-change">+5.6%</span>
            </div>
            <p>Available Volunteers</p>
            <h2>{availableVolunteers}</h2>
            <small>Helping communities</small>
          </div>
        </section>
        )}
      {activePage === "Predictions" && (
        <section className="stats-grid">
          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-icon green">📦</span>
              <span className="stat-change">Live Data</span>
            </div>
            <p>Delivered Pickups</p>
            <h2>{totalDelivered}</h2>
            <small>Successfully delivered orders</small>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-icon orange">🤝</span>
              <span className="stat-change">Live Data</span>
            </div>
            <p>Pending NGO Requests</p>
            <h2>{pendingNGORequests}</h2>
            <small>Requests awaiting approval</small>
          </div>
        </section>
      )}

        {(activePage === "Dashboard" || activePage === "Food Donations") && (
  <section className={`content-grid ${activePage === "Food Donations" ? "donations-page-grid" : ""}`}>

          <div className="panel donations-panel">
            <div className="panel-heading">
              <div>
                <h2>{activePage === "Dashboard" ? "Recent Food Donations" : "All Food Donations"}</h2>
                <p>
                  {activePage === "Dashboard"
                    ? "Discover available surplus food near you."
                    : "Search, filter and manage all available food donations."}
                </p>
              </div>
              {activePage === "Dashboard" && (
                <button
                  className="text-button"
                  onClick={() => setActivePage("Food Donations")}
                >
                  View all →
                </button>
              )}
            </div>

            <div className="food-controls">
              <input
                type="text"
                placeholder="Search food, donor or location..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value="All">All donations</option>
                <option value="Available">Available</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>

            <div className="food-list">
              {filteredFood.map((food) => (
                <div
                  className="food-row clickable-food"
                  key={food.id}
                  onClick={() => setSelectedDonation(food)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedDonation(food);
                   }
                 }}
                >
                  <div className="food-picture">
                    {food.category === "Bakery" ? "🥖" : "🍛"}
                  </div>
                  <div className="food-details">
                    <h3>{food.name}</h3>
                    <p>{food.donor}</p>
                    <small>📍 {food.location}</small>
                  </div>
                  <div className="food-quantity">
                    <strong>{food.quantity}</strong>
                    <small>Meals</small>
                  </div>
                  <div className="food-status">
                    <span className={food.status === "Urgent" ? "urgent" : "available"}>
                      {food.status}
                    </span>
                    <small>{food.time}</small>
                  </div>
                </div>
              ))}
              {filteredFood.length === 0 && (
                <p className="empty-message">No matching food donations found.</p>
              )}
            </div>
          </div>

          {activePage === "Dashboard" && (
          <div className="panel activity-panel">
            <div className="panel-heading">
              <div>
                <h2>Rescue Overview</h2>
                <p>Today's platform activity</p>
              </div>
            </div>

            <div className="impact-card">
              <div className="impact-icon">🌱</div>
              <div>
                <small>Estimated food saved today</small>
                <h2>250 kg</h2>
              </div>
            </div>

            <div className="activity-item">
              <span className="activity-dot green-dot"></span>
              <div>
                <strong>New food donation</strong>
                <p>Royal Celebration Hall added 120 meals.</p>
                <small>15 minutes ago</small>
              </div>
            </div>

            <div className="activity-item">
              <span className="activity-dot purple-dot"></span>
              <div>
                <strong>NGO request received</strong>
                <p>Helping Hands requested 50 meals.</p>
                <small>35 minutes ago</small>
              </div>
            </div>

            <div className="activity-item">
              <span className="activity-dot orange-dot"></span>
              <div>
                <strong>Pickup completed</strong>
                <p>A volunteer completed a food collection.</p>
                <small>1 hour ago</small>
              </div>
            </div>
          </div>
          )}
        </section>
      )}
          
        {activePage === "NGO Requests" && (
          <>
            <section className="stats-grid">
              <div className="stat-card">
                <div className="stat-top">
                  <span className="stat-icon green">📋</span>
                </div>
                <p>Total Requests</p>
                <h2>{ngoRequests.length}</h2>
                <small>Requests received</small>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span className="stat-icon orange">⏳</span>
                </div>
                <p>Pending Requests</p>
                <h2>
                  {ngoRequests.filter(r => r.status === "Pending").length}
                </h2>
                <small>Awaiting approval</small>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span className="stat-icon blue">🤝</span>
                </div>
                <p>Approved Requests</p>
                <h2>
                  {ngoRequests.filter(r => r.status === "Approved").length}
                </h2>
                <small>Ready for coordination</small>
              </div>

              <div className="stat-card">
                <div className="stat-top">
                  <span className="stat-icon purple">🍱</span>
                </div>
                <p>Meals Requested</p>
                <h2>
                  {ngoRequests.reduce((total, r) => total + r.meals, 0)}
                </h2>
                <small>Total meal requirement</small>
              </div>
            </section>

            <section className="panel ngo-panel">
              <div className="panel-heading">
                <div>
                  <h2>NGO Meal Requests</h2>
                  <p>
                    Review partner NGO requirements and manage meal reservations.
                  </p>
                </div>
              </div>

              <div className="food-controls">
                <input
                  type="text"
                  placeholder="Search NGO, food or location..."
                  value={ngoSearch}
                  onChange={(e) => setNgoSearch(e.target.value)}
                />

                <select
                  value={ngoFilter}
                  onChange={(e) => setNgoFilter(e.target.value)}
                >
                  <option value="All">All requests</option>
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              <div className="ngo-request-list">
                {filteredNGORequests.map((request) => (
                  <div className="ngo-request-card" key={request.id}>
                    <div className="ngo-request-main">
                      <div className="ngo-icon">🤝</div>

                      <div className="ngo-details">
                        <h3>{request.ngo}</h3>
                        <p>Contact: {request.contact}</p>
                        <small>📍 {request.location}</small>
                      </div>
                    </div>

                    <div className="ngo-food-info">
                      <strong>{request.food}</strong>
                      <small>{request.meals} meals requested</small>
                      <small>{request.date}</small>
                    </div>

                    <div className="ngo-actions">
                      <span className={`ngo-status ${request.status.toLowerCase()}`}>
                        {request.status}
                      </span>

                      {request.status === "Pending" && (
                        <div className="ngo-action-buttons">
                          <button
                            className="approve-button"
                            onClick={() => updateNGOStatus(request.id, "Approved")}
                          >
                            Approve
                          </button>

                          <button
                            className="reject-button"
                            onClick={() => updateNGOStatus(request.id, "Rejected")}
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {filteredNGORequests.length === 0 && (
                  <p className="empty-message">
                    No matching NGO requests found.
                  </p>
                )}
              </div>
            </section>
          </>
        )}

{activePage === "Volunteers" && (
  <>
    <section className="stats-grid">
      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon green">🚚</span>
        </div>
        <p>Total Volunteers</p>
        <h2>{volunteers.length}</h2>
        <small>Registered volunteers</small>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon green">✅</span>
        </div>
        <p>Available</p>
        <h2>
          {volunteers.filter(v => v.availability === "Available").length}
        </h2>
        <small>Ready for food pickup</small>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon orange">⏳</span>
        </div>
        <p>Busy</p>
        <h2>
          {volunteers.filter(v => v.availability === "Busy").length}
        </h2>
        <small>Currently assigned</small>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon purple">📦</span>
        </div>
        <p>Active Volunteers</p>
        <h2>
          {volunteers.filter(v => v.status === "Active").length}
        </h2>
        <small>Active on platform</small>
      </div>
    </section>

    <section className="panel volunteer-panel">
      <div className="panel-heading">
        <div>
          <h2>Volunteer Management</h2>
          <p>Manage volunteer profiles, availability and pickup assignments.</p>
        </div>
      </div>

      <div className="food-controls">
        <input
          type="text"
          placeholder="Search volunteer or location..."
          value={volunteerSearch}
          onChange={(e) => setVolunteerSearch(e.target.value)}
        />

        <select
          value={volunteerFilter}
          onChange={(e) => setVolunteerFilter(e.target.value)}
        >
          <option value="All">All volunteers</option>
          <option value="Available">Available</option>
          <option value="Busy">Busy</option>
          <option value="Unavailable">Unavailable</option>
        </select>
      </div>

      <div className="volunteer-list">
        {filteredVolunteers.map((volunteer) => (
          <div className="volunteer-card" key={volunteer.id}>
            <div className="volunteer-profile">
              <div className="volunteer-avatar">👤</div>
              <div>
                <h3>{volunteer.name}</h3>
                <p>📍 {volunteer.location}</p>
                <small>📞 {volunteer.phone}</small>
              </div>
            </div>

            <div className="volunteer-assignment">
              <strong>Pickup Assignment</strong>
              <p>{volunteer.assignedPickup}</p>
            </div>

            <div className="volunteer-status-area">
              <span className={`volunteer-status ${volunteer.availability.toLowerCase()}`}>
                {volunteer.availability}
              </span>

              <select
                value={volunteer.availability}
                onChange={(e) =>
                  updateVolunteerAvailability(
                    volunteer.id,
                    e.target.value
                  )
                }
              >
                <option value="Available">Available</option>
                <option value="Busy">Busy</option>
                <option value="Unavailable">Unavailable</option>
              </select>
            </div>
          </div>
        ))}

        {filteredVolunteers.length === 0 && (
          <p className="empty-message">
            No matching volunteers found.
          </p>
        )}
      </div>
    </section>
  </>
)}


{activePage === "Food Tracking" && (
  <>
    <section className="stats-grid">
      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon green">📦</span>
        </div>
        <p>Total Pickups</p>
        <h2>{totalPickups}</h2>
        <small>Food collections registered</small>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon orange">⏳</span>
        </div>
        <p>Awaiting Pickup</p>
        <h2>{awaitingPickup}</h2>
        <small>Waiting for collection</small>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon blue">🚚</span>
        </div>
        <p>In Transit</p>
        <h2>{inTransit}</h2>
        <small>Currently being delivered</small>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon purple">✅</span>
        </div>
        <p>Delivered</p>
        <h2>{delivered}</h2>
        <small>Successful deliveries</small>
      </div>
    </section>

    <section className="panel tracking-panel">
      <div className="panel-heading">
        <div>
          <h2>Food Collection & Delivery Tracking</h2>
          <p>Monitor food pickups, assigned volunteers and delivery progress.</p>
        </div>
      </div>

      <div className="food-controls">
        <input
          type="text"
          placeholder="Search food, donor, NGO or volunteer..."
          value={trackingSearch}
          onChange={(e) => setTrackingSearch(e.target.value)}
        />

        <select
          value={trackingFilter}
          onChange={(e) => setTrackingFilter(e.target.value)}
        >
          <option value="All">All statuses</option>
          <option value="Pending">Pending</option>
          <option value="Picked Up">Picked Up</option>
          <option value="In Transit">In Transit</option>
          <option value="Delivered">Delivered</option>
        </select>
      </div>

      <div className="tracking-list">
        {filteredTracking.map((item) => (
          <div className="tracking-card" key={item.id}>
            <div className="tracking-food">
              <div className="tracking-icon">🍱</div>
              <div>
                <h3>{item.food}</h3>
                <p>{item.meals} meals</p>
                <small>Donor: {item.donor}</small>
              </div>
            </div>

            <div className="tracking-route">
              <p><strong>Pickup:</strong> {item.pickupLocation}</p>
              <p><strong>Delivery:</strong> {item.deliveryLocation}</p>
              <small>NGO: {item.ngo}</small>
            </div>

            <div className="tracking-volunteer">
              <strong>Volunteer</strong>
              <p>{item.volunteer}</p>
            </div>

            <div className="tracking-status-area">
              <span className={`tracking-status ${item.status.toLowerCase().replace(" ", "-")}`}>
                {item.status}
              </span>

              <select
                value={item.status}
                onChange={(e) =>
                  updateTrackingStatus(
                    item.id,
                    e.target.value as FoodTracking["status"]
                  )
                }
              >
                <option value="Pending">Pending</option>
                <option value="Picked Up">Picked Up</option>
                <option value="In Transit">In Transit</option>
                <option value="Delivered">Delivered</option>
              </select>
            </div>
          </div>
        ))}

        {filteredTracking.length === 0 && (
          <p className="empty-message">
            No matching food tracking records found.
          </p>
        )}
      </div>
    </section>
  </>
)}

{activePage === "Predictions" && (
  <>
    <section className="stats-grid">

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon green">🍱</span>
        </div>
        <p>Total Donated Meals</p>
        <h2>{totalDonatedMeals}</h2>
        <small>Across all food listings</small>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon purple">🤝</span>
        </div>
        <p>NGO Meal Demand</p>
        <h2>{totalRequestedMeals}</h2>
        <small>Total meals requested</small>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon blue">🚚</span>
        </div>
        <p>Meals Delivered</p>
        <h2>{totalDeliveredMeals}</h2>
        <small>Successfully delivered</small>
      </div>

      <div className="stat-card">
        <div className="stat-top">
          <span className="stat-icon orange">⏳</span>
        </div>
        <p>Meals In Progress</p>
        <h2>{totalPendingMeals}</h2>
        <small>Not yet delivered</small>
      </div>

    </section>

    <section className="prediction-grid">

      <div className="panel prediction-panel">
        <div className="panel-heading">
          <div>
            <h2>Food Demand Analysis</h2>
            <p>NGO demand based on current meal requests.</p>
          </div>
        </div>

        {sortedFoodDemand.length > 0 ? (
          <div className="prediction-chart">
            {sortedFoodDemand.map((item) => {
              const maximum = Math.max(
                ...sortedFoodDemand.map((food) => food.meals),
                1
              );

              return (
                <div className="prediction-bar-item" key={item.food}>
                  <div className="prediction-bar-heading">
                    <strong>{item.food}</strong>
                    <span>{item.meals} meals</span>
                  </div>

                  <div className="prediction-bar-background">
                    <div
                      className="prediction-bar-fill"
                      style={{
                        width: `${(item.meals / maximum) * 100}%`
                      }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="empty-message">
            No NGO demand data available yet.
          </p>
        )}
      </div>

      <div className="panel prediction-panel">
        <div className="panel-heading">
          <div>
            <h2>Donation Category Analysis</h2>
            <p>Meals donated under each food category.</p>
          </div>
        </div>

        {categoryData.length > 0 ? (
          <div className="category-analysis">
            {categoryData.map((item) => {
              const maximum = Math.max(
                ...categoryData.map((category) => category.meals),
                1
              );

              return (
                <div className="category-item" key={item.category}>
                  <div className="category-heading">
                    <strong>{item.category}</strong>
                    <span>{item.meals} meals</span>
                  </div>

                  <div className="prediction-bar-background">
                    <div
                      className="prediction-bar-fill category-fill"
                      style={{
                        width: `${(item.meals / maximum) * 100}%`
                      }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="empty-message">
            No donation category data available yet.
          </p>
        )}
      </div>

    </section>

    <section className="panel prediction-insight-panel">
      <div className="panel-heading">
        <div>
          <h2>Food Rescue Insights</h2>
          <p>Important observations from current platform data.</p>
        </div>
      </div>

      <div className="insight-list">

        <div className="insight-item">
          <span className="insight-icon">🏆</span>
          <div>
            <strong>Highest Food Demand</strong>
            <p>
              {highestDemandFood
                ? `${highestDemandFood.food} — ${highestDemandFood.meals} meals requested`
                : "No food demand recorded yet."}
            </p>
          </div>
        </div>

        <div className="insight-item">
          <span className="insight-icon">🍽️</span>
          <div>
            <strong>Total NGO Requirements</strong>
            <p>
              {totalRequestedMeals} meals requested by partner NGOs.
            </p>
          </div>
        </div>

        <div className="insight-item">
          <span className="insight-icon">🌱</span>
          <div>
            <strong>Food Rescue Progress</strong>
            <p>
              {totalDonatedMeals > 0
                ? `${Math.round(
                    (totalDeliveredMeals / totalDonatedMeals) * 100
                  )}% of listed meal quantity has been recorded as delivered.`
                : "Add food donations to calculate rescue progress."}
            </p>
          </div>
        </div>

      </div>
    </section>

    <p className="prediction-note">
      Note: These insights are calculated from current platform records.
      They are not yet AI-generated forecasts.
    </p>
  </>
)}
{selectedDonation && (
  <div
    className="modal-overlay"
    onClick={() => setSelectedDonation(null)}
  >
    <div
      className="donation-modal"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="modal-heading">
        <div>
          <span className="welcome-tag">FOOD DONATION DETAILS</span>
          <h2>{selectedDonation.name}</h2>
          <p>Donated by {selectedDonation.donor}</p>
        </div>

        <button
          className="modal-close"
          onClick={() => setSelectedDonation(null)}
          aria-label="Close details"
        >
          ✕
        </button>
      </div>

      <div className="modal-quantity">
        <span>🍱</span>
        <div>
          <small>Available quantity</small>
          <h2>{selectedDonation.quantity} meals</h2>
        </div>
      </div>

      <div className="modal-details-grid">
        <div className="detail-item">
          <small>Food category</small>
          <strong>{selectedDonation.category}</strong>
        </div>

        <div className="detail-item">
          <small>Pickup location</small>
          <strong>{selectedDonation.location}</strong>
        </div>

        <div className="detail-item">
          <small>Preparation date & time</small>
          <strong>
            {selectedDonation.preparedAt
              ? new Date(selectedDonation.preparedAt).toLocaleString()
              : "Not provided"}
          </strong>
        </div>

        <div className="detail-item">
          <small>Expiry / Safe until</small>
          <strong>
            {selectedDonation.expiryAt
              ? new Date(selectedDonation.expiryAt).toLocaleString()
              : "Not provided"}
          </strong>
        </div>

        <div className="detail-item full-field">
          <small>Food safety details</small>
          <p>
            {selectedDonation.safetyNotes || "No food safety details provided."}
          </p>
        </div>
      </div>

      <div className="modal-footer">
        <span className="available">● {selectedDonation.status}</span>
        <button
          className="primary-button"
          onClick={() => setSelectedDonation(null)}
        >
          Close Details
        </button>
      </div>
    </div>
  </div>
)}


        <footer className="footer">
          <span>© 2026 Festive Food Rescue</span>
          <span>Reducing waste. Feeding lives. 🌱</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
