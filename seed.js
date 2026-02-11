const bcrypt = require('bcryptjs');
const { User, sequelize } = require('./models');

async function seed() {
    await sequelize.sync({ force: true });
    
    const admin = {
        username: 'admin',
        password: bcrypt.hashSync('admin123', 10),
        role: 'admin',
        name: 'Администратор',
        age: '30 лет',
        city: 'г. Админск'
    };
    
    await User.create(admin);
    
    console.log('База данных создана заново!');
    console.log('Данные для входа администратора:');
    console.log('Логин: admin');
    console.log('Пароль: admin123');
    console.log('\nДругих пользователей нет. Зарегистрируйте их через форму регистрации.');
    
    process.exit(0);
}

seed().catch(err => {
    console.error('Ошибка при создании базы:', err);
    process.exit(1);
});