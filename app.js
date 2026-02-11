const express = require('express');
const session = require('express-session');
const path = require('path');
const { sequelize, User, Post, ChatMessage, Op } = require('./models');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const fs = require('fs');

const app = express();
 
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadPath = path.join(__dirname, 'public', 'uploads');
        if (!fs.existsSync(uploadPath)) {
            fs.mkdirSync(uploadPath, { recursive: true });
        }
        cb(null, uploadPath);
    },
    filename: function (req, file, cb) {
        const uniqueName = Date.now() + '-' + file.originalname;
        cb(null, uniqueName);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 } 
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
    secret: 'secretkeyvrazryve',
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 24 * 60 * 60 * 1000 } 
}));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const requireAuth = (req, res, next) => {
    if (!req.session.user) {
        return res.redirect('/');
    }
    next();
};

const requireAdmin = (req, res, next) => {
    if (!req.session.user || req.session.user.role !== 'admin') {
        return res.status(403).send('Доступ запрещен');
    }
    next();
};

sequelize.sync({ force: true }).then(async () => {
    console.log('База данных создана заново!');
    
    const hashedPassword = bcrypt.hashSync('admin123', 10);
    const admin = await User.create({
        username: 'admin',
        password: hashedPassword,
        role: 'admin',
        name: 'Админ ВРАЗРЫВЕ',
        age: '42 лет',
        city: 'г. Остров Энштейна',
        about: 'Главный админ этой социальной сети. Люблю всех банить!',
        avatar: '/image/ava.png'
    });
    
    const testUser = await User.create({
        username: 'sobaka',
        password: bcrypt.hashSync('sobaka123', 10),
        role: 'user',
        name: 'Собашко Артемий',
        age: '19 лет',
        city: 'г. Кек',
        about: 'Я абычный сабашко жывушый самай абычнай сабашкой. Люблу кушеть и кушат.',
        avatar: '/image/ava.png'
    });
    
    await Post.create({
        userId: testUser.id,
        content: 'Ну я тут крутой какой-то',
        image: '/image/cool.png',
        likes: 28
    });
    
    await Post.create({
        userId: testUser.id,
        content: 'Вспоминаю детство...',
        image: '/image/mini.png',
        likes: 15
    });
    
    await Post.create({
        userId: admin.id,
        content: 'Добро пожаловать в ВРАЗРЫВЕ!',
        image: null,
        likes: 56
    });
    
    await ChatMessage.create({
        userId: admin.id,
        message: 'Привет! Я администратор этой социальной сети. Пишите мне свои вопросы!',
        isRead: false
    });
    
    await ChatMessage.create({
        userId: testUser.id,
        message: 'Хаюхай! А как дабаветь большие фота в прафайль?',
        isRead: false
    });
    
    await ChatMessage.create({
        userId: admin.id,
        message: 'Привет! Зайдите в редактирование профиля, там есть возможность загрузить фото',
        isRead: false
    });
    
    console.log('Созданы тестовые пользователи:');
    console.log('1. Администратор - admin / admin123');
    console.log('2. Пользователь 1 - sobaka / sobaka123');
    console.log('Созданы начальные сообщения в чате');
});

app.get('/', async (req, res) => {
    try {
        const posts = await Post.findAll({
            include: [{
                model: User,
                attributes: ['id', 'name', 'avatar', 'username']
            }],
            order: [['createdAt', 'DESC']]
        });
        
        res.render('feed', {
            user: req.session.user,
            posts: posts
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Ошибка сервера');
    }
});

app.get('/login', (req, res) => {
    res.render('login');
});

app.get('/register', (req, res) => {
    res.render('register');
});

app.post('/register', async (req, res) => {
    const { username, password, name } = req.body;
    
    if (!username || !password) {
        return res.send('Заполните все поля');
    }
    
    if (username === 'admin') {
        return res.send('Имя "admin" зарезервировано');
    }
    
    try {
        const existingUser = await User.findOne({ where: { username } });
        if (existingUser) {
            return res.send('Пользователь с таким логином уже существует');
        }
        
        const hashedPassword = bcrypt.hashSync(password, 10);
        const newUser = await User.create({
            username,
            password: hashedPassword,
            role: 'user',
            name: name || username,
            age: 'Возраст',
            city: 'г. Ваш',
            about: 'Новый участник ВРАЗРЫВЕ',
            avatar: '/image/ava.png'
        });
        
        req.session.user = newUser;
        res.redirect(`/profile/${newUser.id}`);
    } catch (error) {
        console.error(error);
        res.send('Ошибка при регистрации');
    }
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    
    try {
        const user = await User.findOne({ where: { username } });
        
        if (!user) {
            return res.send('Пользователь не найден');
        }
        
        if (bcrypt.compareSync(password, user.password)) {
            req.session.user = user;
            res.redirect(`/profile/${user.id}`);
        } else {
            res.send('Неверный пароль');
        }
    } catch (error) {
        console.error(error);
        res.send('Ошибка при входе');
    }
});

app.get('/profile/:id', async (req, res) => {
    try {
        const user = await User.findByPk(req.params.id);
        
        if (!user) {
            return res.render('deleted');
        }
        
        const posts = await Post.findAll({
            where: { userId: user.id },
            order: [['createdAt', 'DESC']]
        });
        
        const isOwner = req.session.user && req.session.user.id == user.id;
        const isAdmin = req.session.user && req.session.user.role === 'admin';
        
        res.render('profile', {
            profileUser: user,
            posts: posts,
            isOwner: isOwner,
            isAdmin: isAdmin,
            currentUser: req.session.user
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Ошибка сервера');
    }
});

app.post('/profile/update', requireAuth, upload.single('avatar'), async (req, res) => {
    try {
        const { name, age, city, about } = req.body;
        const updateData = { name, age, city, about };
        
        if (req.file) {
            updateData.avatar = '/uploads/' + req.file.filename;
        }
        
        await User.update(updateData, {
            where: { id: req.session.user.id }
        });
        
        const updatedUser = await User.findByPk(req.session.user.id);
        req.session.user = updatedUser;
        
        res.redirect(`/profile/${req.session.user.id}`);
    } catch (error) {
        console.error(error);
        res.send('Ошибка при обновлении профиля');
    }
});

app.post('/post/create', requireAuth, upload.single('postImage'), async (req, res) => {
    try {
        const { content } = req.body;
        
        if (!content.trim()) {
            return res.send('Пост не может быть пустым');
        }
        
        const postData = {
            userId: req.session.user.id,
            content: content,
            likes: 0
        };
        
        if (req.file) {
            postData.image = '/uploads/' + req.file.filename;
        }
        
        await Post.create(postData);
        
        res.redirect(`/profile/${req.session.user.id}`);
    } catch (error) {
        console.error(error);
        res.send('Ошибка при создании поста');
    }
});

app.post('/post/:id/like', async (req, res) => {
    try {
        const post = await Post.findByPk(req.params.id);
        
        if (!post) {
            return res.json({ success: false, message: 'Пост не найден' });
        }
        
        await post.update({ likes: post.likes + 1 });
        
        res.json({ success: true, likes: post.likes });
    } catch (error) {
        console.error(error);
        res.json({ success: false, message: 'Ошибка' });
    }
});

app.post('/post/:id/delete', requireAuth, async (req, res) => {
    try {
        const post = await Post.findByPk(req.params.id);
        
        if (!post) {
            return res.send('Пост не найден');
        }
        
        if (post.userId !== req.session.user.id && req.session.user.role !== 'admin') {
            return res.status(403).send('Нет прав для удаления');
        }
        
        await post.destroy();
        
        res.redirect(req.headers.referer || '/');
    } catch (error) {
        console.error(error);
        res.send('Ошибка при удалении поста');
    }
});

app.get('/chat/messages', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.json([]);
        }
        
        const messages = await ChatMessage.findAll({
            include: [{
                model: User,
                attributes: ['id', 'name', 'role']
            }],
            order: [['createdAt', 'ASC']],
            limit: 100
        });
        
        res.json(messages);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при получении сообщений' });
    }
});

app.post('/chat/send', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({ error: 'Требуется авторизация' });
        }
        
        const { message } = req.body;
        
        if (!message || !message.trim()) {
            return res.status(400).json({ error: 'Сообщение не может быть пустым' });
        }
        
        await ChatMessage.create({
            userId: req.session.user.id,
            message: message.trim(),
            isRead: false
        });
        
        res.json({ success: true, message: 'Сообщение отправлено' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при отправке сообщения' });
    }
});

app.get('/admin', requireAdmin, async (req, res) => {
    try {
        const users = await User.findAll({
            where: { username: { [Op.ne]: 'admin' } },
            order: [['createdAt', 'DESC']]
        });
        
        const posts = await Post.findAll({
            include: [{ model: User, attributes: ['name'] }],
            order: [['createdAt', 'DESC']],
            limit: 50
        });
        
        const chatMessages = await ChatMessage.findAll({
            include: [{ model: User, attributes: ['name', 'role'] }],
            order: [['createdAt', 'DESC']],
            limit: 100
        });
        
        const allUsers = await User.findAll({
            where: { username: { [Op.ne]: 'admin' } },
            order: [['name', 'ASC']]
        });
        
        res.render('admin', {
            users: users,
            posts: posts,
            chatMessages: chatMessages,
            allUsers: allUsers,
            currentUser: req.session.user
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Ошибка сервера');
    }
});

app.post('/admin/chat/send', requireAdmin, async (req, res) => {
    try {
        const { message } = req.body;
        
        if (!message || !message.trim()) {
            return res.status(400).json({ error: 'Сообщение не может быть пустым' });
        }
        
        await ChatMessage.create({
            userId: req.session.user.id,
            message: message.trim(),
            isRead: false
        });
        
        res.json({ success: true, message: 'Сообщение отправлено' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при отправке сообщения' });
    }
});

app.post('/admin/chat/send-to-user', requireAdmin, async (req, res) => {
    try {
        const { message, userId } = req.body;
        
        if (!message || !message.trim()) {
            return res.status(400).json({ error: 'Сообщение не может быть пустым' });
        }
        
        if (!userId) {
            return res.status(400).json({ error: 'Выберите пользователя' });
        }
        
        await ChatMessage.create({
            userId: req.session.user.id,
            message: `[Личное сообщение] ${message.trim()}`,
            isRead: false
        });
        
        res.json({ success: true, message: 'Личное сообщение отправлено' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при отправке сообщения' });
    }
});

app.get('/admin/chat/unread', requireAdmin, async (req, res) => {
    try {
        const unreadMessages = await ChatMessage.findAll({
            where: { 
                userId: { [Op.ne]: req.session.user.id },
                isRead: false 
            },
            include: [{ model: User, attributes: ['name', 'role'] }],
            order: [['createdAt', 'DESC']],
            limit: 10
        });
        
        if (unreadMessages.length > 0) {
            const messageIds = unreadMessages.map(msg => msg.id);
            await ChatMessage.update(
                { isRead: true },
                { where: { id: messageIds } }
            );
        }
        
        res.json(unreadMessages);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при получении сообщений' });
    }
});

app.get('/admin/users', requireAdmin, async (req, res) => {
    try {
        const users = await User.findAll({
            where: { username: { [Op.ne]: 'admin' } },
            include: [{
                model: Post,
                attributes: ['id'],
                required: false
            }],
            order: [['createdAt', 'DESC']]
        });
        
        const usersWithStats = users.map(user => {
            const userJson = user.toJSON();
            userJson.postCount = user.Posts ? user.Posts.length : 0;
            return userJson;
        });
        
        res.render('admin-users', {
            users: usersWithStats,
            currentUser: req.session.user
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Ошибка сервера');
    }
});

app.post('/admin/user/:id/delete', requireAdmin, async (req, res) => {
    try {
        const user = await User.findByPk(req.params.id);
        
        if (!user) {
            return res.send('Пользователь не найден');
        }
        
        if (user.username === 'admin') {
            return res.send('Нельзя удалить администратора');
        }
        
        await Post.destroy({ where: { userId: user.id } });
        
        await ChatMessage.destroy({ where: { userId: user.id } });
        
        await user.destroy();
        
        res.redirect('/admin/users');
    } catch (error) {
        console.error(error);
        res.send('Ошибка при удалении пользователя');
    }
});

app.post('/admin/user/:id/block', requireAdmin, async (req, res) => {
    try {
        const user = await User.findByPk(req.params.id);
        
        if (!user) {
            return res.send('Пользователь не найден');
        }
        
        if (user.username === 'admin') {
            return res.send('Нельзя заблокировать администратора');
        }
        
        res.redirect('/admin/users');
    } catch (error) {
        console.error(error);
        res.send('Ошибка при блокировке пользователя');
    }
});

app.post('/admin/users/delete-all', requireAdmin, async (req, res) => {
    try {
        const nonAdminUsers = await User.findAll({
            where: { username: { [Op.ne]: 'admin' } },
            attributes: ['id']
        });
        
        const userIds = nonAdminUsers.map(user => user.id);
        if (userIds.length > 0) {
            await Post.destroy({ where: { userId: userIds } });
            await ChatMessage.destroy({ where: { userId: userIds } });
        }
        
        await User.destroy({
            where: { username: { [Op.ne]: 'admin' } }
        });
        
        res.redirect('/admin');
    } catch (error) {
        console.error(error);
        res.send('Ошибка при удалении пользователей');
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Сервер запущен на http://localhost:${PORT}`);
});