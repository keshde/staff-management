const express = require("express");
const mongoose=require("mongoose");
const cors = require("cors");
require("dotenv").config();
const morgan = require("morgan");
const winston = require("winston");

const app=express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

mongoose
  .connect(
    process.env.MONGODB_URI || "mongodb://localhost:27017/staff-management",
    {
        useNewUrlParser: true,
        useUnifiedTopology: true,
    }

   )
   .then(() => console.log("Connected to MongoDB"))
   .catch((err) => console.error("MongoDB connection error: ", err));


   //configure winston logger
const logger= winston.createLogger({
    level:'info',
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
    ),
    transports:[
        new winston.transport.File({ filename: 'error.log', level: 'error' }),
        new winston.transport.File({filename:'combined.log'}),
        new winston.transport.console({
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.simple()
            )
        })
    ]
});

app.use(
    morgan(":method :url : status :response-time ms - :res[content-length]")
);

//Custom API Logger Middleware
const apiLogger = (req, res, next) => {
    const start =Date.now();
    res.on('finish',() => {
        const duration =Date.now() - start;
        logger.info({
            method:req.method,
            path:req.path,
            status:res.statusCode,
            duration: `${duration}ms`,
            params:req.params,
            query: req.query,
            body:req.method !=='GET' ? req.body: undefined
                
        });
    });
    next();
};

app.use(apiLogger);

// Error Handling middleware

app.use((err,req, res, next) => {
    logger.error({
        message: err.message,
        stack: err.stack,
        method:req.method,
        path:req.path,
        params:req.params,
        query: req.query,
        body:req.method !=='GET' ? req.body: undefined
                
    });
    res.status(500).json({message: 'Internal server error'});
});

const staffSchema = new mongoose.Schema(
  {
    name: {

        type:String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
    },
    course: {
        type: String,
        required: true,
    },
    enrollmwntDate: {
        type: Date,
        required: true,
    },
    status: {
        type: String,
        enum: ["active","inactive"],
        default: "active",
    },
  },
  {
    timestamps: true,
  }

);

const Staff = mongoose.model("Staff", staffSchema);

const courseSchema = new mongoose.Schema(
    {
        name: {
            type:String,
            required: true,
            unique: true
        },
        description: {
        type: String,
        required: true
        },
        duration: {
            type: Number,
            require: true
        },
        status: {
            type: String,
            enum: ["active","inactive"],
            default: "active"
        }
    },{
        timestamps: true
    }
);

const Course = mongoose.model("Course", courseSchema);

//Course Routes

app.get('/api/courses',async(req,res)=>{
        try{
         const courses = await Course.find().sort({ name: 1});
         logger.info('Retrived ${courses.length} courses successfully');
         res.json(courses);
        }catch (error) {
         logger.error("Error fetching courses:", error);
         res.status(500).json({message: error.message});
        }        
})

app.post("/api/courses",async(req,res)=>{
  try {
    const course =new Course(req.body);
    const savedCourse = await course.save();
    logger.info("New course created:",{
      courseId: savedCourse._id,
      name: savedCourse.name,
    });
    res.status(201).json(savedCourse);
  }catch (error){
    logger.error("Error creating course:",error);
    res.status(400).json({ message: error.message});
  }

});
app.put("/api/courses/:id",async (req,rs)=>{
  try {
    const course =await Course.findByIdAndUpdate(req.params.id,req.body,{
        new:true,
    });
    if (!course) {
       logger.warn("Course not found for update:",{courseId: req.params.id});
       return res.status(404).json({message: "Course not found"});
    }
    logger.info("Course updates successfully:",{
      courseId: course._id,
      name: course.name,
    });
    res.json(course);
  } catch (error) {
    logger.error("Error updating course ", error);
    res.status(400).json({message: error.message});
  }
});

app.delete("/api/courses/:id",async(req,res)=> {
  try {
    const enrolledStaff = await Staff.countDocuments({
        course: req.params.id,
    });
    if (enrolledStaff > 0) {
      logger.warn("Attempted to delete course with enrolled staff:",{
        courseId: req.params.id,
        enrolledStaff,
      });
      return res
        .status(400)
        .json({message: "Cannot delete course with enrolled staff"});
        
    }
    const course = await Course.findByIdAndDelete(req.params.id);
    if (!course){
      logger.warn("Course not found for deletion:", {
        courseId: req.params.id,
      });
      return res.status(404).json({message: "Coursenit found"});  
    }
    logger.info("Course deleted successfully:", {
      courseId: course._id,
      name:course.name,  
    });
    res.json({message:"Course deleted successfully"});
  } catch (error) {
    logger.error("Error deleting course:", error);
    res.status(500).json({message: error.message});
  } 
});

app.get("/api/courses/:id", async(req , res)=> {
  try {
    const course= await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ message: "Course not found"});  
    }
    res.json(course);
  } catch (error) {
    logger.error("Error fetching course:", error);
    res.status(500).json({message: error.message});
  } 
});
//staff routes
app.get("/api/staff", async(req,res)=> {
  try {
    const staff= await Staff.find().sort({ createAt: -1});
    logger.info(`Retrieved ${staff.length} staff successfully`);
    res.json(staff);
  } catch (error) {
    logger.error("Error fetching staff:", error);
    res.status(500).json({message: error.message});
  }     
});
app.post("/api/staff", async(req , res)=> {
  try {
    const staff =new Staff(req.body);
    const savedStaff = await staff.save();
    logger.info("New staff created :", {
        staffId: savedStaff._id,
        name: savedStaff.name,
        course: savedStaff.course,
    });
    res.status(201).json(savedStaff);
  } catch (eror) {
    logger.error("Error creating staff:" , error);
    res.status(400).json({message: eror.message});
  } 
});
app.put("/api/staff/:id", async (req, res) => {
  try {
    const staff = await Staff.findByIdAndUpdate (req.params.id, req.body, {
      new: true,
    });
    if (!staff) {
      logger.warn("Staff not found for update:", {
        staffId: req.params.id,
      });
      return res.status(404).json({ message: "Staff not found" });
    }
    logger.info("Staff updated successfully:", {
      staffId: staff._id,
      name: staff.name,
      course: staff.course,
    });
    res.json(staff);
  } catch (error) {
    logger.error("Error updating staff: " , error);
    res.status(400).json({message: error.message});
  }
});

app.delete("/api/staff/:id", async (req, res) => {
  try {
    const staff = await Staff.findByIdAndDelete(req.params.id);
    if (!staff) {
      logger.warn("Staff not found for deletion:", {
        staffId: req.params.id,
      });
      return res.status(404).json({message: "Staff not found" });
    }
    logger.info("Staff deleted successfully:", {
      staffId: staff._id,
      name: staff.name,
      course: staff.course,
    });  
    res.json({message: "Staff deleted successfully" });
  } catch (error) {
    logger.error("Error deleting staff:", error);
    res.status(500).json({message: error.message});
  }
});
app.get("/api/staff/search", async (req, res) =>{
  try {
    const searchTerm = req.query.q;
    logger.info("Staff search initiated:", (searchTerm));
    const staff = await Staff.find({
      $or: [
        { name: { $regex: searchTerm, $options: "1" } },
        { course: { $regex: searchTerm, Soptions: "1" } },
        { email: { $regex: searchTerm, $options: "1" } },
      ], 
    });
    logger.info("Staff search completed:", {
      searchTerm,
      resultsCount:staff.length,
    });
    res.json(staff);
  } catch (error) {
    logger.error("Error searching staff:" , error);
    res.status(500).json({message:error.message});
  }
});    

//dashboard stats
app.get('/api/dashboard/stats', async (req, res) => {
    try {
        const stats = await getDashboardStats();
        logger.info('Dashboard statistics retrieved successfully:', stats);
        res.json(stats);
    } catch (error) {
        logger.error('Error fetching dashboard stats:', error);
        res.status(500).json({message: error.message});
    }
});
// Helper function for dashboard stats
async function getDashboardStats() {
    const totalStaff =await Staff.countDocuments();
    const activeStaff = await Staff.countDocuments({ status: 'active' });
    const totalCourses = await Staff.countDocuments();
    const activeCourses = await Staff.countDocuments ({ status: 'active' });
    const courseCounts = await Staff.aggregate([
        {$group: {id: 'Scourse', count: { $sum: 1}}}
    ]);
    return {
        totalStaff,
        activeStaff,
        totalCourses,
        activeCourses,
        courseCounts
    };
}        
// Basic health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'UP',
        timestamp:new Date(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development'
    });
});
// Detailed health check endpoint with MongoDB connection status 
app.get('/health/detailed', async (req, res) => {
    try {
        // Check MongoDB connection
        const dbStatus = mongoose.connection.readyState === 1 ? 'Connected': 'Disconnected';
        // Get system metrics
        const systemInfo = {
            memory: {
                total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
                used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
                unit: 'MB'
            },
            uptime: {
                seconds: Math.round(process.uptime()),
                formatted: formatUptime (process.uptime())
            },    
            nodeVersion: process.version,
            platform: process.platform
        };
        // Response object
        const healthCheck = {
            status: 'UP',
            timestamp: new Date(),
            database: {
                status: dbStatus,
                name: 'MongoDB',
                host: mongoose.connection.host
            },    
            system: systemInfo,
            environment: process.env.NODE_ENV || 'development'
        };
        res.status(200).json(healthCheck);
    } catch (error) {
        res.status(500).json({
            status: 'DOWN',
            timestamp: new Date(),
            error: error.message
        });
    }
});


